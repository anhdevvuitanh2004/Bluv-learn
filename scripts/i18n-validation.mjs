import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import ts from 'typescript';
import { duplicateJsonKeys } from './content-validation.mjs';

async function allFiles(directory) {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true }).catch(() => [])) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) found.push(...(await allFiles(path)));
    else if (entry.isFile()) found.push(path);
  }
  return found;
}

function flattenKeys(value, prefix = '') {
  const keys = [];
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === 'object' && !Array.isArray(child)) keys.push(...flattenKeys(child, path));
    else keys.push(path);
  }
  return keys;
}

export function sourceUsage(source, catalogKeys) {
  const file = ts.createSourceFile('translation-usage.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const namespaces = new Set();
  const translationKeys = new Set();
  const collectStrings = (node, values) => {
    if (ts.isStringLiteralLike(node)) values.add(node.text);
    else ts.forEachChild(node, (child) => collectStrings(child, values));
  };
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      if (node.expression.text === 'useTranslations' || node.expression.text === 'getTranslations') {
        const [argument] = node.arguments;
        if (argument && ts.isStringLiteralLike(argument)) namespaces.add(argument.text);
        if (argument && ts.isObjectLiteralExpression(argument)) {
          for (const property of argument.properties) {
            if (
              ts.isPropertyAssignment(property) &&
              property.name.getText(file) === 'namespace' &&
              ts.isStringLiteralLike(property.initializer)
            ) {
              namespaces.add(property.initializer.text);
            }
          }
        }
      }
      if (node.expression.text === 't') {
        for (const argument of node.arguments) collectStrings(argument, translationKeys);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  const used = new Set();
  for (const translationKey of translationKeys) {
    if (catalogKeys.has(translationKey)) used.add(translationKey);
    for (const namespace of namespaces) {
      const namespacedKey = `${namespace}.${translationKey}`;
      if (catalogKeys.has(namespacedKey)) used.add(namespacedKey);
    }
  }
  return used;
}

export function findUiLiteralViolations(entries) {
  const errors = [];
  const visibleAttributes = new Set([
    'alt',
    'aria-label',
    'aria-description',
    'aria-valuetext',
    'placeholder',
    'title',
  ]);
  for (const [path, text] of entries) {
    const kind = path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, kind);
    const isTranslationKey = (node) => {
      let current = node.parent;
      while (current && !ts.isJsxExpression(current)) {
        if (
          ts.isCallExpression(current) &&
          ts.isIdentifier(current.expression) &&
          current.expression.text === 't' &&
          current.arguments.some((argument) => {
            let parent = node.parent;
            while (parent && parent !== current) {
              if (parent === argument) return true;
              parent = parent.parent;
            }
            return argument === node;
          })
        ) {
          return true;
        }
        current = current.parent;
      }
      return false;
    };
    const isMetadataDeclaration = (node) => {
      let current = node.parent;
      while (current) {
        if (ts.isVariableDeclaration(current) && ts.isIdentifier(current.name) && current.name.text === 'metadata')
          return true;
        if (
          (ts.isFunctionDeclaration(current) || ts.isMethodDeclaration(current)) &&
          current.name &&
          ts.isIdentifier(current.name) &&
          current.name.text === 'generateMetadata'
        ) {
          return true;
        }
        current = current.parent;
      }
      return false;
    };
    const jsxExpressionHost = (node) => {
      let current = node.parent;
      while (current && !ts.isJsxExpression(current)) {
        if (ts.isJsxAttribute(current) && current.initializer && !ts.isJsxExpression(current.initializer)) {
          return undefined;
        }
        current = current.parent;
      }
      return current?.parent;
    };
    const visit = (node) => {
      if (
        ts.isPropertyAssignment(node) &&
        ['title', 'description'].includes(node.name.getText(file).replaceAll(/["']/g, '')) &&
        isMetadataDeclaration(node) &&
        (ts.isStringLiteralLike(node.initializer) ||
          ts.isNoSubstitutionTemplateLiteral(node.initializer) ||
          ts.isTemplateExpression(node.initializer))
      ) {
        errors.push(
          `${path}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}: hardcoded page metadata ${node.name.getText(file).replaceAll(/["']/g, '')}.`,
        );
      }
      if (ts.isJsxText(node) && node.getText(file).trim())
        errors.push(
          `${path}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}: visible JSX text must come from a locale catalog.`,
        );
      if (
        ts.isJsxAttribute(node) &&
        visibleAttributes.has(node.name.getText(file)) &&
        node.initializer &&
        ts.isStringLiteral(node.initializer)
      ) {
        errors.push(
          `${path}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}: hardcoded UI attribute ${node.name.getText(file)}.`,
        );
      }
      if (ts.isStringLiteralLike(node) && !isTranslationKey(node)) {
        const host = jsxExpressionHost(node);
        if (host && ts.isJsxAttribute(host) && visibleAttributes.has(host.name.getText(file))) {
          errors.push(
            `${path}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}: hardcoded UI attribute ${host.name.getText(file)}.`,
          );
        } else if (host && (ts.isJsxElement(host) || ts.isJsxFragment(host))) {
          errors.push(
            `${path}:${file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1}: hardcoded visible UI string.`,
          );
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return errors;
}

export async function validateCatalogs(directory) {
  const errors = [];
  const catalogs = {};
  for (const locale of ['en', 'vi']) {
    const path = join(directory, `${locale}.json`);
    const raw = await readFile(path, 'utf8').catch(() => null);
    if (raw === null) {
      errors.push(`${path}: catalog is missing.`);
      continue;
    }
    for (const key of duplicateJsonKeys(raw)) errors.push(`${path}: duplicate JSON key ${key}.`);
    try {
      catalogs[locale] = JSON.parse(raw);
    } catch {
      errors.push(`${path}: invalid JSON.`);
    }
  }
  if (!catalogs.en || !catalogs.vi) return { errors };
  const englishKeys = flattenKeys(catalogs.en);
  const vietnameseKeys = flattenKeys(catalogs.vi);
  for (const key of englishKeys) if (!vietnameseKeys.includes(key)) errors.push(`missing locale key vi: ${key}`);
  for (const key of vietnameseKeys) if (!englishKeys.includes(key)) errors.push(`unused locale key vi: ${key}`);
  const sources = await allFiles(directory === 'messages' ? join(process.cwd(), 'src') : directory);
  const sourceEntries = await Promise.all(
    sources.filter((path) => /\.(?:tsx|ts)$/.test(path)).map(async (path) => [path, await readFile(path, 'utf8')]),
  );
  const uiErrors = findUiLiteralViolations(sourceEntries);
  errors.push(...uiErrors);
  const allKeys = new Set(englishKeys);
  const used = new Set();
  for (const [, source] of sourceEntries) for (const key of sourceUsage(source, allKeys)) used.add(key);
  for (const key of englishKeys) if (!used.has(key)) errors.push(`unused locale key en: ${key}`);
  return { errors };
}
