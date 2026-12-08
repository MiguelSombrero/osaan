import { AuthUnavailable } from '@/components/auth-unavailable';

// The route guard shows this, under the address asked for, when the session
// store or the database does not answer
export default function AuthUnavailablePage() {
  return <AuthUnavailable />;
}
