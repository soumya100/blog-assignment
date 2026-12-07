const { validateStagingMongoTarget } = require('../../src/config/database');

describe('staging MongoDB target isolation', () => {
  // URL parsing only: reserved .invalid hosts and no database credentials.
  const expectedDatabase = 'devlog_staging_ci';
  const expectedHost = 'cluster.staging.example.invalid';
  const stagingUri = `mongodb+srv://${expectedHost}/${expectedDatabase}?retryWrites=true`;

  it('accepts only the configured staging host and staging database', () => {
    expect(validateStagingMongoTarget(stagingUri, expectedDatabase, expectedHost)).toBe(true);
  });

  it('rejects a production or otherwise unexpected hostname', () => {
    expect(() => validateStagingMongoTarget(
      `mongodb+srv://cluster.production.example.invalid/${expectedDatabase}`,
      expectedDatabase,
      expectedHost
    )).toThrow(/Staging MongoDB target mismatch/);
  });

  it('rejects a non-staging database name even on the staging cluster', () => {
    expect(() => validateStagingMongoTarget(
      `mongodb+srv://${expectedHost}/devlog`,
      'devlog',
      expectedHost
    )).toThrow(/STAGING_DB_NAME with the devlog_staging_ prefix/);
  });

  it('rejects a URI whose database does not match the configured staging database', () => {
    expect(() => validateStagingMongoTarget(
      `mongodb+srv://${expectedHost}/devlog_staging_other`,
      expectedDatabase,
      expectedHost
    )).toThrow(/Staging MongoDB target mismatch/);
  });

  it('rejects a dbName query override pointing outside the configured staging database', () => {
    expect(() => validateStagingMongoTarget(
      `${stagingUri}&dbName=devlog`,
      expectedDatabase,
      expectedHost
    )).toThrow(/Staging MongoDB target mismatch/);
  });
  it('rejects a production database path even when a staging query override is supplied', () => {
    expect(() => validateStagingMongoTarget(
      `mongodb+srv://${expectedHost}/devlog?dbName=${expectedDatabase}`,
      expectedDatabase,
      expectedHost
    )).toThrow(/Staging MongoDB target mismatch/);
  });

  it('rejects duplicate and case-variant database overrides', () => {
    expect(() => validateStagingMongoTarget(
      `${stagingUri}&dbName=${expectedDatabase}&DBNAME=devlog`,
      expectedDatabase,
      expectedHost
    )).toThrow(/Staging MongoDB target mismatch/);
  });

  it('rejects non-MongoDB schemes', () => {
    expect(() => validateStagingMongoTarget(
      `https://${expectedHost}/${expectedDatabase}`,
      expectedDatabase,
      expectedHost
    )).toThrow(/Staging MongoDB target mismatch/);
  });
});
