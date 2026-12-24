import { ColleagueProfile } from '@/components/profile/colleague-profile';

export default async function ColleagueProfilePage({ params }: { params: Promise<{ employeeId: string }> }) {
  const { employeeId } = await params;
  return <ColleagueProfile employeeId={employeeId} />;
}
