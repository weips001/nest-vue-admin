module.exports = {
  "displayName": "wx-api",
  "rootDir": "../..",
  "testEnvironment": "node",
  "roots": [
    "<rootDir>/apps/wx-api/src"
  ],
  "testRegex": ".*\\.spec\\.ts$",
  "transform": {
    "^.+\\.ts$": [
      "ts-jest",
      {
        "tsconfig": "apps/wx-api/tsconfig.app.json"
      }
    ]
  },
  "moduleNameMapper": {
    "^@app/([^/]+)(?:/(.*))?$": "<rootDir>/libs/$1/src/$2",
    "^@/(.*)$": "<rootDir>/apps/wx-api/src/$1"
  }
};
