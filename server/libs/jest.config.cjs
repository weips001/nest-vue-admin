module.exports = {
  "displayName": "shared",
  "rootDir": "..",
  "testEnvironment": "node",
  "roots": [
    "<rootDir>/libs"
  ],
  "testRegex": ".*\\.spec\\.ts$",
  "transform": {
    "^.+\\.ts$": [
      "ts-jest",
      {
        "tsconfig": "tsconfig.json"
      }
    ]
  },
  "moduleNameMapper": {
    "^@app/([^/]+)(?:/(.*))?$": "<rootDir>/libs/$1/src/$2"
  }
};
