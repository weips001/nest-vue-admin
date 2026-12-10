import fs from 'node:fs';
import path from 'node:path';
import ts from '../server/node_modules/typescript/lib/typescript.js';

const server = path.resolve('server');
function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(path.join(directory, entry.name)) : entry.name.endsWith('.ts') ? [path.join(directory, entry.name)] : []);
}
const errors = [];
for (const file of [...files(path.join(server, 'libs')), ...files(path.join(server, 'apps'))]) {
  const relative = path.relative(server, file).replaceAll('\\', '/');
  const app = relative.match(/^apps\/([^/]+)/)?.[1];
  const configPath = path.join(server, app ? `apps/${app}/tsconfig.app.json` : 'tsconfig.json');
  const loaded = ts.readConfigFile(configPath, p => fs.readFileSync(p, 'utf8'));
  const config = ts.parseJsonConfigFileContent(loaded.config, ts.sys, path.dirname(configPath));
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  function visit(node) {
    let value;
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) value = node.moduleSpecifier.text;
    if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText(source) === 'require') && ts.isStringLiteral(node.arguments[0])) value = node.arguments[0].text;
    if (value) {
      const resolved = ts.resolveModuleName(value, file, config.options, ts.sys).resolvedModule?.resolvedFileName;
      const target = resolved ? path.relative(server, resolved).replaceAll('\\', '/') : value;
      if ((relative.startsWith('libs/') && (target.startsWith('apps/') || value.startsWith('@/'))) || (app && target.startsWith('apps/') && !target.startsWith(`apps/${app}/`))) errors.push(`${relative}: forbidden dependency ${value}`);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
else console.log('Nest dependency boundaries passed');
