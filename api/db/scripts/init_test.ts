import { emptyDbTest } from './empty_db_test.ts';
import { runSeedTest } from './run_seed_test.ts';
import { isDirectRun, reportFailure, withTestDb } from './testOnly.ts';

// Empty the test database, then insert every seed file.
export const initTest = async (): Promise<void> => {
  await withTestDb(async (db) => {
    await emptyDbTest(db);
    await runSeedTest(db);
  });
};

if (isDirectRun(import.meta.url)) {
  initTest().then(() => process.exit(0)).catch(reportFailure);
}
