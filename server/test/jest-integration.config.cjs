module.exports = {
  rootDir:'..',testEnvironment:'node',testMatch:['<rootDir>/test/integration/**/*.spec.ts'],
  transform:{'^.+\\.ts$':['ts-jest',{tsconfig:'apps/wx-api/tsconfig.app.json'}]},
  moduleNameMapper:{'^@app/([^/]+)(?:/(.*))?$':'<rootDir>/libs/$1/src/$2'},
};
