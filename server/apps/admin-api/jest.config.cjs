module.exports = {
  "displayName": "admin-api",
  "rootDir": "../..",
  "testEnvironment": "node",
  "roots": [
    "<rootDir>/apps/admin-api/src"
  ],
  "testRegex": ".*\\.spec\\.ts$",
  "transform": {
    "^.+\\.ts$": [
      "ts-jest",
      {
        "tsconfig": "apps/admin-api/tsconfig.app.json"
      }
    ]
  },
  "moduleNameMapper": {
    "^@app/([^/]+)(?:/(.*))?$": "<rootDir>/libs/$1/src/$2",
    "^@/(.*)$": "<rootDir>/apps/admin-api/src/$1"
  }
};
