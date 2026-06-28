#!/usr/bin/env node

/**
 * Bundle Size Budget Checker
 * 
 * This script checks the built bundle sizes and fails if they exceed budgets.
 * Run after `npm run build` to validate bundle sizes.
 * 
 * Budgets (gzipped):
 * - Initial chunk (index*.js): < 200 KB
 * - Vendor chunks: reasonable limits per chunk
 * - Total initial load: < 800 KB
 */

import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { gzipSync } from 'zlib';

const DIST_DIR = join(process.cwd(), 'dist', 'assets');

// Bundle size budgets (in KB, gzipped)
const BUDGETS = {
  'index': { maxSize: 250, warnSize: 200 },
  'vendor-react': { maxSize: 100, warnSize: 80 },
  'vendor-three': { maxSize: 150, warnSize: 130 },
  'vendor-tensorflow': { maxSize: 450, warnSize: 400 },
  'vendor-ui': { maxSize: 150, warnSize: 130 },
  'vendor-supabase': { maxSize: 50, warnSize: 40 },
  'vendor-ml': { maxSize: 30, warnSize: 25 },
  'vendor-query': { maxSize: 15, warnSize: 12 },
};

function getGzippedSize(filePath) {
  const content = readFileSync(filePath);
  const gzipped = gzipSync(content);
  return gzipped.length / 1024; // KB
}

function checkBundleSizes() {
  console.log('📊 Checking bundle sizes...\n');
  
  const files = readdirSync(DIST_DIR);
  const jsFiles = files.filter(f => f.endsWith('.js'));
  
  let hasError = false;
  let hasWarning = false;
  const results = [];
  
  for (const file of jsFiles) {
    const filePath = join(DIST_DIR, file);
    const sizeKB = getGzippedSize(filePath);
    
    // Find matching budget
    let budgetKey = null;
    for (const key of Object.keys(BUDGETS)) {
      if (file.startsWith(key)) {
        budgetKey = key;
        break;
      }
    }
    
    const budget = budgetKey ? BUDGETS[budgetKey] : null;
    const status = budget 
      ? (sizeKB > budget.maxSize ? '❌' : sizeKB > budget.warnSize ? '⚠️' : '✅')
      : '📦';
    
    results.push({
      file: file.slice(0, 40).padEnd(40),
      size: `${sizeKB.toFixed(1)} KB`,
      budget: budget ? `${budget.maxSize} KB` : 'N/A',
      status,
      sizeNum: sizeKB,
      budgetMax: budget?.maxSize || Infinity,
    });
    
    if (budget && sizeKB > budget.maxSize) {
      hasError = true;
    } else if (budget && sizeKB > budget.warnSize) {
      hasWarning = true;
    }
  }
  
  // Sort by size descending
  results.sort((a, b) => b.sizeNum - a.sizeNum);
  
  // Print results
  console.log('┌' + '─'.repeat(72) + '┐');
  console.log('│ File                                        │ Size      │ Budget    │ Status │');
  console.log('├' + '─'.repeat(72) + '┤');
  
  for (const r of results) {
    const row = `│ ${r.file} │ ${r.size.padStart(9)} │ ${r.budget.padStart(9)} │ ${r.status}     │`;
    console.log(row);
  }
  
  console.log('└' + '─'.repeat(72) + '┘');
  
  // Calculate total initial load (index + vendor-react)
  const indexFile = results.find(r => r.file.startsWith('index'));
  const reactFile = results.find(r => r.file.startsWith('vendor-react'));
  
  if (indexFile && reactFile) {
    const initialLoad = indexFile.sizeNum + reactFile.sizeNum;
    console.log(`\n📈 Initial bundle size: ${initialLoad.toFixed(1)} KB (index + vendor-react)`);
    
    if (initialLoad > 250) {
      console.log('❌ ERROR: Initial bundle exceeds 250 KB budget!');
      hasError = true;
    } else if (initialLoad > 200) {
      console.log('⚠️  WARNING: Initial bundle approaching budget limit.');
      hasWarning = true;
    } else {
      console.log('✅ Initial bundle size is within budget.');
    }
  }
  
  // Summary
  console.log('\n' + '='.repeat(74));
  
  if (hasError) {
    console.log('❌ BUNDLE SIZE CHECK FAILED - Some chunks exceed maximum budget!');
    console.log('   Consider further code splitting or lazy loading.');
    process.exit(1);
  } else if (hasWarning) {
    console.log('⚠️  BUNDLE SIZE WARNING - Some chunks approaching budget limits.');
    console.log('   Monitor bundle sizes to prevent regression.');
    process.exit(0);
  } else {
    console.log('✅ All bundle sizes are within budget!');
    process.exit(0);
  }
}

checkBundleSizes();