/**
 * Local database verification for My Spents.
 *
 * Runs the real Supabase migration against an in-memory PostgreSQL (PGlite),
 * with a minimal stand-in for Supabase's `auth` schema. It then checks:
 *   - schema, triggers, constraints and category functions
 *   - Row Level Security isolation between two users
 *   - lending / repayment consistency and cascade behaviour
 *
 * It never connects to a real Supabase project and never changes real data.
 * Run with:  bun run verify:db
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';

const here = dirname(fileURLToPath(import.meta.url));
const migrationPath = join(here, '..', 'supabase', 'migrations', '20261220000000_init_myspents.sql');
const migration = readFileSync(migrationPath, 'utf8');

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

let passed = 0;
const failures = [];

function ok(condition, message) {
  if (!condition) throw new Error(message);
  passed += 1;
  console.log(`  ok  ${message}`);
}

function eq(actual, expected, message) {
  const same = JSON.stringify(actual) === JSON.stringify(expected);
  if (!same) {
    throw new Error(`${message} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
  }
  passed += 1;
  console.log(`  ok  ${message}`);
}

function num(value) {
  return Number(value);
}

async function section(name, fn) {
  console.log(`\n${name}`);
  try {
    await fn();
  } catch (error) {
    failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    console.error(`  FAIL  ${error instanceof Error ? error.message : String(error)}`);
  }
}

const db = new PGlite();

async function asUser(userId) {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
  await db.exec('set role authenticated');
}

async function asAdmin() {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', '', false)");
}

async function asAnon() {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub', '', false)");
  await db.exec('set role anon');
}

async function expectError(sql, pattern, message) {
  let errorMessage = null;
  try {
    await db.exec(sql);
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : String(error);
  }
  ok(errorMessage !== null, `${message} (expected an error)`);
  const matched = typeof pattern === 'string' ? errorMessage.includes(pattern) : pattern.test(errorMessage);
  ok(matched, `${message} -> message: "${errorMessage}"`);
}

async function queryRows(sql, params = []) {
  const result = await db.query(sql, params);
  return result.rows;
}

async function one(sql, params = []) {
  const rows = await queryRows(sql, params);
  if (rows.length !== 1) throw new Error(`Expected 1 row, got ${rows.length} for: ${sql}`);
  return rows[0];
}

async function count(table, where = 'true', params = []) {
  const row = await one(`select count(*)::int as c from public.${table} where ${where}`, params);
  return Number(row.c);
}

async function run() {
  // -------------------------------------------------------------------------
  // Supabase auth stand-in (only what the migration needs)
  // -------------------------------------------------------------------------
  await db.exec(`
    create schema if not exists auth;
    create role anon nologin;
    create role authenticated nologin;

    create table auth.users (
      id uuid primary key default gen_random_uuid(),
      email text,
      raw_user_meta_data jsonb not null default '{}'::jsonb
    );

    create or replace function auth.uid()
    returns uuid
    language sql
    stable
    as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;

    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    grant usage on schema public to anon, authenticated;
  `);

  // -------------------------------------------------------------------------
  // Apply the real migration
  // -------------------------------------------------------------------------
  await section('Migration applies cleanly', async () => {
    await db.exec(migration);
    ok(true, 'migration SQL executed without errors');

    const tables = await queryRows(
      "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name",
    );
    eq(
      tables.map((row) => row.table_name),
      ['categories', 'expenses', 'lending_records', 'profiles', 'repayments'],
      'all five tables exist',
    );

    const rls = await queryRows(
      "select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname",
    );
    eq(rls.map((row) => row.relname), ['categories', 'expenses', 'lending_records', 'profiles', 'repayments'], 'RLS metadata readable');
    ok(rls.every((row) => row.relrowsecurity === true), 'row level security is enabled on every table');

    const policyCount = await one("select count(*)::int as c from pg_policies where schemaname = 'public'");
    eq(Number(policyCount.c), 19, '19 ownership policies exist');
  });

  // -------------------------------------------------------------------------
  // Signup trigger, profile and default categories
  // -------------------------------------------------------------------------
  await section('New user trigger: profile and default categories', async () => {
    await db.exec(`
      insert into auth.users (id, email, raw_user_meta_data)
      values
        ('${USER_A}', 'aarav@example.com', '{"full_name":"Aarav Sharma"}'::jsonb),
        ('${USER_B}', 'meera@example.com', '{}'::jsonb);
    `);

    const profileA = await one('select full_name, email, default_currency, theme_preference, notify_monthly_summary from public.profiles where id = $1', [USER_A]);
    eq(profileA.full_name, 'Aarav Sharma', 'full name is taken from signup metadata');
    eq(profileA.email, 'aarav@example.com', 'email is stored in the profile');
    eq(profileA.default_currency, 'INR', 'INR is the default currency');
    eq(profileA.theme_preference, 'lavender', 'lavender is the default theme');
    eq(profileA.notify_monthly_summary, true, 'monthly summary preference has a sensible default');

    const profileB = await one('select full_name, email from public.profiles where id = $1', [USER_B]);
    eq(profileB.full_name, 'meera', 'missing full name falls back to the email prefix');

    eq(await count('categories', 'user_id = $1', [USER_A]), 13, '13 default categories are seeded for user A');
    eq(await count('categories', 'user_id = $1', [USER_B]), 13, '13 default categories are seeded for user B');
    eq(await count('categories', 'user_id = $1 and is_default', [USER_A]), 13, 'all seeded categories are marked as default');
    const names = await queryRows('select name from public.categories where user_id = $1 order by sort_order', [USER_A]);
    eq(
      names.map((row) => row.name),
      [
        'Food & Dining', 'Groceries', 'Transportation', 'Shopping', 'Bills & Utilities',
        'Entertainment', 'Health & Medical', 'Travel', 'Education', 'Rent & Housing',
        'Personal Care', 'Family', 'Other',
      ],
      'default category list matches the app',
    );
  });

  // -------------------------------------------------------------------------
  // RLS: expenses
  // -------------------------------------------------------------------------
  let expenseLunchId = '';

  await section('Expenses: validation and RLS isolation', async () => {
    await asUser(USER_A);
    const inserted = await one(
      `insert into public.expenses (expense_name, amount, category, transaction_date, currency, payment_method, description)
       values ('Team lunch', 250.50, 'Food & Dining', '2026-12-20', 'INR', 'UPI', 'Friday lunch')
       returning id, user_id, amount`,
    );
    expenseLunchId = inserted.id;
    eq(inserted.user_id, USER_A, 'owner defaults to the signed-in user');
    eq(num(inserted.amount), 250.5, 'expense amount is stored');

    await db.exec(`
      insert into public.expenses (expense_name, amount, category, transaction_date, currency, payment_method)
      values ('Design book', 29.99, 'Education', '2026-12-18', 'USD', 'Credit Card');
    `);

    await expectError(
      "insert into public.expenses (expense_name, amount, category, transaction_date, currency, payment_method) values ('Bad amount', 0, 'Other', '2026-12-20', 'INR', 'Cash')",
      /check constraint/i,
      'zero amount is rejected by the database',
    );
    await expectError(
      "insert into public.expenses (expense_name, amount, category, transaction_date, currency, payment_method) values ('Bad currency', 10, 'Other', '2026-12-20', 'inr', 'Cash')",
      /check constraint/i,
      'lowercase currency code is rejected',
    );
    await expectError(
      "insert into public.expenses (expense_name, amount, category, transaction_date, currency, payment_method) values ('Bad method', 10, 'Other', '2026-12-20', 'INR', 'Bitcoin')",
      /check constraint/i,
      'unknown payment method is rejected',
    );
    await expectError(
      "insert into public.expenses (expense_name, amount, category, transaction_date, currency, payment_method) values ('   ', 10, 'Other', '2026-12-20', 'INR', 'Cash')",
      /check constraint/i,
      'blank expense name is rejected',
    );
    await expectError(
      `insert into public.expenses (user_id, expense_name, amount, category, transaction_date, currency, payment_method) values ('${USER_B}', 'Forged row', 10, 'Other', '2026-12-20', 'INR', 'Cash')`,
      /row-level security/i,
      'user A cannot insert an expense owned by user B',
    );

    await asUser(USER_B);
    eq(await count('expenses'), 0, 'user B sees no expenses from user A');
    const updateAttempt = await queryRows('update public.expenses set amount = 999 where id = $1 returning id', [expenseLunchId]);
    eq(updateAttempt.length, 0, 'user B cannot update user A expense');
    const deleteAttempt = await queryRows('delete from public.expenses where id = $1 returning id', [expenseLunchId]);
    eq(deleteAttempt.length, 0, 'user B cannot delete user A expense');

    await asUser(USER_A);
    eq(await count('expenses'), 2, 'user A still sees both own expenses');
    const lunch = await one('select amount, expense_name, description from public.expenses where id = $1', [expenseLunchId]);
    eq(num(lunch.amount), 250.5, 'user A expense was not changed by user B');
    eq(lunch.description, 'Friday lunch', 'optional description is stored');
  });

  // -------------------------------------------------------------------------
  // Profiles and categories: RLS and privileged functions
  // -------------------------------------------------------------------------
  await section('Profiles, categories and database functions security', async () => {
    await asUser(USER_B);
    const profiles = await queryRows('select id, full_name from public.profiles');
    eq(profiles.length, 1, 'user B only sees own profile');
    eq(profiles[0].id, USER_B, 'profile returned belongs to user B');
    const blockedUpdate = await queryRows("update public.profiles set full_name = 'Hacker' where id = $1 returning id", [USER_A]);
    eq(blockedUpdate.length, 0, 'user B cannot update user A profile');
    await expectError(`delete from public.profiles where id = '${USER_A}'`, /permission denied/i, 'profiles cannot be deleted by signed-in users');

    const categories = await queryRows('select user_id from public.categories');
    eq(categories.length, 13, 'user B only sees own 13 categories');
    ok(categories.every((row) => row.user_id === USER_B), 'every category returned belongs to user B');
    await expectError(`select public.seed_default_categories('${USER_A}')`, /permission denied/i, 'clients cannot call seed_default_categories directly');
    await expectError(`insert into auth.users (id, email) values ('33333333-3333-4333-8333-333333333333', 'x@example.com')`, /permission denied/i, 'clients cannot insert auth users');
    await db.exec('select public.ensure_user_setup()');

    await asUser(USER_A);
    const ownCategories = await queryRows('select count(*)::int as c from public.categories');
    eq(Number(ownCategories[0].c), 13, 'ensure_user_setup is idempotent and does not duplicate categories');
    const updated = await queryRows("update public.profiles set full_name = 'Aarav S.', default_currency = 'USD', theme_preference = 'mist' where id = $1 returning full_name, default_currency, theme_preference", [USER_A]);
    eq(updated.length, 1, 'user A can update own profile');
    eq(updated[0].default_currency, 'USD', 'default currency preference is saved');
    eq(updated[0].theme_preference, 'mist', 'theme preference is saved');
    await expectError("update public.profiles set theme_preference = 'dark' where id = '" + USER_A + "'", /check constraint/i, 'invalid theme value is rejected');
    await expectError("update public.profiles set default_currency = 'usd' where id = '" + USER_A + "'", /check constraint/i, 'invalid currency code is rejected');

    await asAnon();
    await expectError('select * from public.expenses', /permission denied/i, 'anonymous role cannot read expenses');
    await expectError('select * from public.profiles', /permission denied/i, 'anonymous role cannot read profiles');
    await asAdmin();
  });

  // -------------------------------------------------------------------------
  // Category RPCs
  // -------------------------------------------------------------------------
  await section('Category management: rename, validation and delete rules', async () => {
    // Read user B's category id as the database owner; user A cannot see it through RLS.
    const bFood = await one('select id from public.categories where user_id = $1 and name = $2', [USER_B, 'Food & Dining']);
    await asUser(USER_A);
    const food = await one('select id from public.categories where user_id = $1 and name = $2', [USER_A, 'Food & Dining']);
    const groceries = await one('select id from public.categories where user_id = $1 and name = $2', [USER_A, 'Groceries']);

    await db.query('select public.update_category($1, $2, $3, $4)', [food.id, 'Meals', 'cafe-outline', '#FF5500']);
    const renamed = await one('select name, icon, color from public.categories where id = $1', [food.id]);
    eq(renamed.name, 'Meals', 'category name is updated');
    eq(renamed.icon, 'cafe-outline', 'category icon is updated');
    eq(renamed.color, '#FF5500', 'category color is updated');
    eq(await count('expenses', "category = 'Meals' and user_id = $1", [USER_A]), 1, 'existing expense follows the renamed category');

    await db.exec("insert into public.expenses (expense_name, amount, category, transaction_date, currency, payment_method) values ('Coffee', 80, 'Meals', '2026-12-19', 'INR', 'Cash')");
    await db.query('select public.update_category($1, $2, $3, $4)', [food.id, 'Dining Out', 'restaurant-outline', '#F97316']);
    eq(await count('expenses', "category = 'Dining Out' and user_id = $1", [USER_A]), 2, 'all expenses follow a second rename');
    eq(await count('expenses', "category = 'Meals' and user_id = $1", [USER_A]), 0, 'old category name is fully replaced');

    await expectError(
      `select public.update_category('${groceries.id}', 'dining out', 'basket-outline', '#16A34A')`,
      /already exists/i,
      'duplicate category names are rejected (case-insensitive)',
    );
    await expectError(
      `select public.update_category('${groceries.id}', '', 'basket-outline', '#16A34A')`,
      /between 1 and 40/i,
      'empty category name is rejected',
    );
    await expectError(
      `select public.update_category('${groceries.id}', 'Food', 'basket-outline', 'red')`,
      /valid color/i,
      'invalid category color is rejected',
    );
    await expectError(
      `select public.update_category('${groceries.id}', 'Food', '', '#16A34A')`,
      /icon/i,
      'empty category icon is rejected',
    );
    await expectError(
      `select public.update_category('${bFood.id}', 'Stolen', 'cafe-outline', '#FF5500')`,
      /Category not found/i,
      'user A cannot rename a category owned by user B',
    );
    await expectError(
      `select public.delete_category('${food.id}')`,
      /Default categories cannot be deleted/i,
      'default categories cannot be deleted',
    );

    const custom = await one(
      "insert into public.categories (user_id, name, icon, color) values ($1, 'Subscriptions', 'film-outline', '#6D28D9') returning id",
      [USER_A],
    );
    await expectError(
      "insert into public.categories (user_id, name, icon, color) values ('" + USER_A + "', 'subscriptions', 'film-outline', '#6D28D9')",
      /duplicate key|unique/i,
      'duplicate custom category insert is rejected by the unique index (case-insensitive)',
    );
    await db.query('select public.delete_category($1)', [custom.id]);
    eq(await count('categories', 'id = $1', [custom.id]), 0, 'unused custom category can be deleted');

    const pets = await one(
      "insert into public.categories (user_id, name, icon, color) values ($1, 'Pets', 'paw-outline', '#0891B2') returning id",
      [USER_A],
    );
    await db.exec("insert into public.expenses (expense_name, amount, category, transaction_date, currency, payment_method) values ('Pet food', 300, 'Pets', '2026-12-17', 'INR', 'UPI')");
    await expectError(
      `select public.delete_category('${pets.id}')`,
      /used by transactions/i,
      'a category that is used by transactions cannot be deleted',
    );
    await db.query('select public.update_category($1, $2, $3, $4)', [pets.id, 'Animals', 'paw-outline', '#0891B2']);
    eq(await count('expenses', "category = 'Animals' and user_id = $1", [USER_A]), 1, 'renaming a custom category updates its expense');
    await db.exec("delete from public.expenses where category = 'Animals'");
    await db.query('select public.delete_category($1)', [pets.id]);
    eq(await count('categories', 'id = $1', [pets.id]), 0, 'custom category can be deleted after its transactions are removed');

    await asUser(USER_B);
    eq((await queryRows('select name from public.categories where user_id = $1 and name = $2', [USER_B, 'Food & Dining'])).length, 1, 'user B default categories are unaffected by user A changes');
    eq((await queryRows('select name from public.categories where user_id = $1 and name = $2', [USER_B, 'Dining Out'])).length, 0, 'user B has no renamed category from user A');
    await asAdmin();
  });

  // -------------------------------------------------------------------------
  // Lending and repayments
  // -------------------------------------------------------------------------
  let loanAId = '';
  let loanBId = '';

  await section('Lending and repayments: triggers, constraints and currency', async () => {
    await asUser(USER_A);
    const loan = await one(
      `insert into public.lending_records (person_name, original_amount, outstanding_amount, status, currency, lent_date, expected_repayment_date, description)
       values ('Rohan', 1000, 1, 'repaid', 'INR', '2026-12-01', '2026-12-31', 'Emergency help')
       returning id, outstanding_amount, status`,
    );
    loanAId = loan.id;
    eq(num(loan.outstanding_amount), 1000, 'outstanding amount is derived on insert, ignoring client value');
    eq(loan.status, 'pending', 'status starts as pending on insert, ignoring client value');

    const second = await one(
      `insert into public.lending_records (person_name, original_amount, currency, lent_date)
       values ('Sneha', 100, 'USD', '2026-12-05') returning id`,
    );
    loanBId = second.id;
    eq(await count('lending_records', "currency = 'USD' and user_id = $1", [USER_A]), 1, 'a second loan in another currency is stored separately');
    await expectError(
      "insert into public.lending_records (person_name, original_amount, lent_date, expected_repayment_date) values ('Bad dates', 100, '2026-12-10', '2026-12-01')",
      /check constraint/i,
      'expected repayment date before the lent date is rejected',
    );
    await expectError(
      "insert into public.lending_records (person_name, original_amount, currency, lent_date) values ('Bad currency', 100, 'usd', '2026-12-05')",
      /check constraint/i,
      'lowercase lending currency is rejected',
    );

    const first = await one(
      `insert into public.repayments (lending_record_id, amount, repayment_date, description)
       values ($1, 400, '2026-12-10', 'First part') returning id`,
      [loanAId],
    );
    let record = await one('select outstanding_amount, status from public.lending_records where id = $1', [loanAId]);
    eq(num(record.outstanding_amount), 600, 'partial repayment reduces the outstanding amount');
    eq(record.status, 'partial', 'partial repayment sets status to partial');

    await expectError(
      `insert into public.repayments (lending_record_id, amount, repayment_date) values ('${loanAId}', 700, '2026-12-11')`,
      /cannot be more than the amount lent/i,
      'overpayment is rejected by the database',
    );
    record = await one('select outstanding_amount, status from public.lending_records where id = $1', [loanAId]);
    eq(num(record.outstanding_amount), 600, 'outstanding amount stays correct after rejected overpayment');
    eq(await count('repayments', 'lending_record_id = $1', [loanAId]), 1, 'rejected overpayment did not create a repayment');

    await expectError(
      `update public.lending_records set original_amount = 300 where id = '${loanAId}'`,
      /cannot be less than the total already repaid/i,
      'amount lent cannot be edited below what was already repaid',
    );
    record = await one('select original_amount, outstanding_amount, status from public.lending_records where id = $1', [loanAId]);
    eq(num(record.original_amount), 1000, 'original amount is unchanged after rejected edit');

    const finalPart = await one(
      `insert into public.repayments (lending_record_id, amount, repayment_date, description)
       values ($1, 600, '2026-12-15', 'Final part') returning id`,
      [loanAId],
    );
    record = await one('select outstanding_amount, status from public.lending_records where id = $1', [loanAId]);
    eq(num(record.outstanding_amount), 0, 'full repayment clears the outstanding amount');
    eq(record.status, 'repaid', 'full repayment sets status to repaid');

    await expectError(
      `insert into public.repayments (lending_record_id, amount, repayment_date) values ('${loanAId}', 1, '2026-12-16')`,
      /cannot be more than the amount lent/i,
      'repayment on a fully repaid loan is rejected',
    );
    await expectError(
      `update public.repayments set amount = 700 where id = '${finalPart.id}'`,
      /cannot be more than the amount lent/i,
      'editing a repayment above the remaining balance is rejected',
    );
    record = await one('select outstanding_amount, status from public.lending_records where id = $1', [loanAId]);
    eq(num(record.outstanding_amount), 0, 'outstanding amount is unchanged after rejected repayment edit');

    await db.query('update public.repayments set amount = 100 where id = $1', [first.id]);
    record = await one('select outstanding_amount, status from public.lending_records where id = $1', [loanAId]);
    eq(num(record.outstanding_amount), 300, 'editing a repayment recalculates the outstanding amount');
    eq(record.status, 'partial', 'reducing a repayment keeps status partial while a balance remains');
    await db.query('update public.repayments set amount = 400 where id = $1', [first.id]);
    record = await one('select outstanding_amount, status from public.lending_records where id = $1', [loanAId]);
    eq(num(record.outstanding_amount), 0, 'outstanding amount recalculates when an earlier repayment is restored');
    eq(record.status, 'repaid', 'status recalculates to repaid when the full amount is restored');

    await db.query('delete from public.repayments where id = $1', [finalPart.id]);
    record = await one('select outstanding_amount, status from public.lending_records where id = $1', [loanAId]);
    eq(num(record.outstanding_amount), 600, 'deleting a repayment restores the outstanding amount');
    eq(record.status, 'partial', 'deleting a repayment sets status back to partial');
    eq(await count('repayments', 'lending_record_id = $1', [loanAId]), 1, 'one repayment remains after deletion');

    await expectError(
      `insert into public.repayments (lending_record_id, amount, repayment_date) values ('${loanBId}', 0, '2026-12-16')`,
      /check constraint/i,
      'zero-value repayments are rejected',
    );
  });

  // -------------------------------------------------------------------------
  // RLS for lending and repayments across users
  // -------------------------------------------------------------------------
  await section('Lending and repayments: cross-user isolation', async () => {
    await asUser(USER_B);
    eq(await count('lending_records'), 0, 'user B sees no lending records from user A');
    eq(await count('repayments'), 0, 'user B sees no repayments from user A');
    const updateLoan = await queryRows('update public.lending_records set person_name = $1 where id = $2 returning id', ['Hacked', loanAId]);
    eq(updateLoan.length, 0, 'user B cannot update user A lending record');
    const deleteLoan = await queryRows('delete from public.lending_records where id = $1 returning id', [loanAId]);
    eq(deleteLoan.length, 0, 'user B cannot delete user A lending record');
    const updateRepayment = await queryRows('update public.repayments set amount = 1 where lending_record_id = $1 returning id', [loanAId]);
    eq(updateRepayment.length, 0, 'user B cannot update user A repayments');
    const deleteRepayment = await queryRows('delete from public.repayments where lending_record_id = $1 returning id', [loanAId]);
    eq(deleteRepayment.length, 0, 'user B cannot delete user A repayments');

    await expectError(
      `insert into public.repayments (lending_record_id, amount, repayment_date) values ('${loanAId}', 10, '2026-12-16')`,
      /row-level security/i,
      'user B cannot add a repayment to user A lending record',
    );

    const ownLoan = await one(
      "insert into public.lending_records (person_name, original_amount, currency, lent_date) values ('Vikram', 500, 'INR', '2026-12-08') returning id",
    );
    await db.exec(`insert into public.repayments (lending_record_id, amount, repayment_date) values ('${ownLoan.id}', 200, '2026-12-09')`);
    eq(await count('lending_records'), 1, 'user B sees own lending record');
    eq(await count('repayments'), 1, 'user B sees own repayment');
    const own = await one('select outstanding_amount, status from public.lending_records where id = $1', [ownLoan.id]);
    eq(num(own.outstanding_amount), 300, 'user B outstanding amount is calculated correctly');
    eq(own.status, 'partial', 'user B status is partial');

    await asUser(USER_A);
    eq(await count('lending_records'), 2, 'user A still sees only own two lending records');
    const loanA = await one('select person_name, outstanding_amount, status from public.lending_records where id = $1', [loanAId]);
    eq(loanA.person_name, 'Rohan', 'user A lending record was not changed by user B');
    eq(num(loanA.outstanding_amount), 600, 'user A outstanding amount was not changed by user B');
    eq(await count('repayments'), 1, 'user A still sees own repayment only');
    await asAdmin();
  });

  // -------------------------------------------------------------------------
  // Cascade delete
  // -------------------------------------------------------------------------
  await section('Deleting a lending record cascades to its repayments', async () => {
    await asUser(USER_A);
    eq(await count('repayments', 'lending_record_id = $1', [loanAId]), 1, 'one repayment exists before deleting the loan');
    await db.exec(`delete from public.lending_records where id = '${loanAId}'`);
    eq(await count('lending_records', 'id = $1', [loanAId]), 0, 'lending record is deleted');
    eq(await count('repayments', 'lending_record_id = $1', [loanAId]), 0, 'repayments cascade-delete with the lending record');
    eq(await count('lending_records', 'id = $1', [loanBId]), 1, 'other lending record of the same user is untouched');
    await asAdmin();
  });

  await section('Deleting an auth user removes all of their data', async () => {
    const beforeB = {
      profiles: await count('profiles', 'id = $1', [USER_B]),
      categories: await count('categories', 'user_id = $1', [USER_B]),
      expenses: await count('expenses', 'user_id = $1', [USER_B]),
      lending: await count('lending_records', 'user_id = $1', [USER_B]),
      repayments: await count('repayments', 'user_id = $1', [USER_B]),
    };
    eq(beforeB.profiles, 1, 'user B profile exists before deletion');
    eq(beforeB.categories, 13, 'user B categories exist before deletion');
    await db.query('delete from auth.users where id = $1', [USER_B]);
    eq(await count('profiles', 'id = $1', [USER_B]), 0, 'profile is removed');
    eq(await count('categories', 'user_id = $1', [USER_B]), 0, 'categories are removed');
    eq(await count('expenses', 'user_id = $1', [USER_B]), 0, 'expenses are removed');
    eq(await count('lending_records', 'user_id = $1', [USER_B]), 0, 'lending records are removed');
    eq(await count('repayments', 'user_id = $1', [USER_B]), 0, 'repayments are removed');
    eq(await count('profiles', 'id = $1', [USER_A]), 1, 'user A profile is untouched');
    eq(await count('expenses', 'user_id = $1', [USER_A]), 3, 'user A expenses are untouched');
  });
}

try {
  await run();
} finally {
  await db.close();
}

console.log(`\nDatabase verification finished: ${passed} checks passed, ${failures.length} failed.`);
if (failures.length > 0) {
  console.error('\nFailures:');
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
