import { useTranslation } from '../hooks/useTranslation';

function StatItem({ label, value }) {
  return (
    <div className="stat-item">
      <span className="stat-item-value">{value}</span>
      <span className="stat-item-label">{label}</span>
    </div>
  );
}

export default function ProfileStatistics({ role, statistics = {} }) {
  const { t } = useTranslation();
  const prefix = `publicProfile.stats.${role}`;

  if (role === 'interviewer') {
    return (
      <div className="stats-grid">
        <StatItem label={t(`${prefix}.assigned`)} value={statistics.interviews_assigned || 0} />
        <StatItem label={t(`${prefix}.completed`)} value={statistics.interviews_completed || 0} />
        <StatItem label={t(`${prefix}.scheduled`)} value={statistics.interviews_scheduled || 0} />
        <StatItem label={t(`${prefix}.recommended`)} value={statistics.recommended_count || 0} />
      </div>
    );
  }

  if (role === 'project_manager') {
    return (
      <div className="stats-grid">
        <StatItem label={t(`${prefix}.projects`)} value={statistics.projects_owned || 0} />
        <StatItem label={t(`${prefix}.vacancies`)} value={statistics.open_vacancies || 0} />
        <StatItem label={t(`${prefix}.applications`)} value={statistics.total_applications_received || 0} />
        <StatItem label={t(`${prefix}.hires`)} value={statistics.accepted_hires || 0} />
      </div>
    );
  }

  return (
    <div className="stats-grid">
      <StatItem label={t(`${prefix}.applications`)} value={statistics.total_applications || 0} />
      <StatItem label={t(`${prefix}.interviews`)} value={statistics.interviews_completed || 0} />
      <StatItem label={t(`${prefix}.accepted`)} value={statistics.accepted_applications || 0} />
      <StatItem label={t(`${prefix}.active`)} value={statistics.active_applications || 0} />
    </div>
  );
}
