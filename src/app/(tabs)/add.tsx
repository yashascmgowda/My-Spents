import React from 'react';
import { Redirect } from 'expo-router';

/** The center Add button opens /expense-form. This route is only a safe fallback. */
export default function AddTabFallback() {
  return <Redirect href="/expense-form" />;
}
