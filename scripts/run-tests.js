const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TEST_DIR = path.join(ROOT, 'src/tests');

function findTests(dir) {
    return fs.readdirSync(dir, { withFileTypes: true })
        .flatMap(entry => {
            const fullPath = path.join(dir, entry.name);

            if (entry.isDirectory()) {
                return findTests(fullPath);
            }

            return entry.isFile() && entry.name.endsWith('.js')
                ? [fullPath]
                : [];
        })
        .sort();
}

const files = findTests(TEST_DIR);

let passed = 0;
let failed = 0;
let unreported = 0;
let passedFiles = 0;
let failedFiles = 0;

console.log(`\nIRIS-IRC: running ${files.length} test files\n`);

for (const file of files) {
    const relative = path.relative(ROOT, file);

    console.log(`\n========== ${relative} ==========\n`);

    const result = spawnSync(process.execPath, [file], {
        cwd: ROOT,
        encoding: 'utf8',
        maxBuffer: 50 * 1024 * 1024
    });

    const output = (result.stdout || '') + (result.stderr || '');
    process.stdout.write(output);

    const resultLines = output.match(
        /^\[RESULT\].*?:\s*(\d+)\s*\/\s*(\d+)/gm
    ) || [];

    if (resultLines.length > 0) {
        for (const line of resultLines) {
            const match = line.match(/(\d+)\s*\/\s*(\d+)/);
            passed += Number(match[1]);
            failed += Number(match[2]) - Number(match[1]);
        }
    } else {
        const passLines = output.match(/^\[PASS\]/gm) || [];
        const failLines = output.match(/^\[FAIL\]/gm) || [];

        if (passLines.length || failLines.length) {
            passed += passLines.length;
            failed += failLines.length;
        } else {
            unreported++;
        }
    }

    if (result.status === 0) {
        passedFiles++;
        console.log(`[FILE PASS] ${relative}`);
    } else {
        failedFiles++;
        console.log(`[FILE FAIL] ${relative}`);
        if (result.error) {
            console.error(result.error.message);
        }
    }
}

console.log('\n');
console.log('================================================');
console.log('       IRIS-IRC — COMPLETE TEST SUMMARY');
console.log('================================================');
console.log(`Test files:                 ${files.length}`);
console.log(`Passed test files:          ${passedFiles}`);
console.log(`Failed test files:          ${failedFiles}`);
console.log('------------------------------------------------');
console.log(`Reported checks:            ${passed + failed}`);
console.log(`Passed checks:              ${passed}`);
console.log(`Failed checks:              ${failed}`);
console.log(`Files without check count:  ${unreported}`);
console.log('================================================');
console.log(
    failedFiles === 0 && failed === 0
        ? 'RESULT: ALL REPORTED TESTS PASSED'
        : 'RESULT: TEST FAILURES DETECTED'
);
console.log('================================================\n');

process.exitCode = failedFiles > 0 || failed > 0 ? 1 : 0;
