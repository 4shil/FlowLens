import { redirect } from 'next/navigation';

// Authentication is removed: there is no session to end.
export default function () {
  redirect('/');
}
