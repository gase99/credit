import { db } from 'sdk';

export default async function () {
  const health = await db.run(
    "DELETE FROM service_health WHERE checked_at < unixepoch() - 2592000",
  );
  const signals = await db.run(
    "DELETE FROM signal_history WHERE created_at < unixepoch() - 7776000",
  );
  const reports = await db.run(
    "DELETE FROM user_reports WHERE created_at < unixepoch() - 31536000",
  );
  const backtests = await db.run(
    "DELETE FROM backtest_runs WHERE created_at < unixepoch() - 31536000",
  );
  return {
    serviceHealthDeleted: health.rowsAffected,
    signalHistoryDeleted: signals.rowsAffected,
    reportsDeleted: reports.rowsAffected,
    backtestRunsDeleted: backtests.rowsAffected,
  };
}
