const { withProjectBuildGradle } = require('expo/config-plugins');
const { appendGradleScript } = require('./gradleScript.cjs');

module.exports = function withAndroidSqliteNdk(config) {
  return withProjectBuildGradle(config, (project) =>
    appendGradleScript(
      project,
      'android-sqlite-ndk.gradle',
      'SQLite를 앱과 같은 NDK로 빌드한다.',
    ),
  );
};
