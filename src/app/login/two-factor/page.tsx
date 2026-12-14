import { redirect } from 'next/navigation';

// Authentication is removed: the login page no longer exists.
export default function () {
  redirect('/');
}
