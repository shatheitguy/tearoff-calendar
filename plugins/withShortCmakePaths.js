// Windows limits paths to 260 characters. React Native's native build nests
// object files so deeply that some go over that, so ask CMake to hash long
// object paths. Harmless on macOS/Linux.
const { withAppBuildGradle } = require('expo/config-plugins');

const LINE = 'externalNativeBuild { cmake { arguments "-DCMAKE_OBJECT_PATH_MAX=240" } }';

module.exports = function withShortCmakePaths(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes('CMAKE_OBJECT_PATH_MAX')) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /defaultConfig\s*\{/,
        (m) => `${m}\n        // Windows: keep CMake object paths under 260 characters\n        ${LINE}`,
      );
    }
    return cfg;
  });
};
