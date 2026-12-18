import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const CLI_PATH = path.resolve('dist/cli.js');
const TIMEOUT = 30_000;

function withHome<T>(run: (home: string) => T): T {
  const home = mkdtempSync(path.join(tmpdir(), 'noxctl-236-'));
  try {
    return run(home);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

function env(home: string) {
  return { ...process.env, HOME: home, USERPROFILE: home, NOXCTL_PROFILE: 'default' };
}

function cli(args: string[], input?: string): string {
  return withHome((home) =>
    execFileSync(process.execPath, [CLI_PATH, ...args], {
      encoding: 'utf-8',
      env: env(home),
      input,
      timeout: TIMEOUT,
    }),
  );
}

function payloadOf(output: string): Record<string, unknown> {
  const marker = 'Request payload:\n';
  const start = output.indexOf(marker);
  expect(start).toBeGreaterThanOrEqual(0);
  return JSON.parse(output.slice(start + marker.length)) as Record<string, unknown>;
}

describe('NOX-236 CLI commands', () => {
  it('previews a company-wide settings create from --input without contacting Fortnox', () => {
    const output = cli(
      ['terms-of-payments', 'create', '--input', '-', '--dry-run'],
      JSON.stringify({ Code: '45', Description: '45 dagar' }),
    );
    expect(output).toContain('company-wide');
    expect(payloadOf(output)).toEqual({ TermsOfPayment: { Code: '45', Description: '45 dagar' } });
  });

  it('previews an update without the identifier in the body', () => {
    const output = withHome((home) => {
      const file = path.join(home, 'account.json');
      writeFileSync(file, JSON.stringify({ Account: 1930 }));
      return execFileSync(
        process.execPath,
        [CLI_PATH, 'predefined-accounts', 'update', 'BG', '--input', file, '--dry-run'],
        { encoding: 'utf-8', env: env(home), timeout: TIMEOUT },
      );
    });
    expect(payloadOf(output)).toEqual({ PreDefinedAccount: { Account: 1930 } });
  });

  it('rejects unknown or invalid fields with the same schema as the MCP tool', () => {
    const result = withHome((home) =>
      spawnSync(process.execPath, [CLI_PATH, 'units', 'create', '--input', '-', '--dry-run'], {
        encoding: 'utf-8',
        env: env(home),
        input: JSON.stringify({ Code: 'st', Descriptoin: 'Styck' }),
        timeout: TIMEOUT,
      }),
    );
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toMatch(/Descriptoin|Description/);
  });

  it('validates contract template input like the MCP tool (Codex review)', () => {
    const run = (args: string[], body: unknown) =>
      withHome((home) =>
        spawnSync(
          process.execPath,
          [CLI_PATH, 'contract-templates', ...args, '--input', '-', '--dry-run'],
          {
            encoding: 'utf-8',
            env: env(home),
            input: JSON.stringify(body),
            timeout: TIMEOUT,
          },
        ),
      );
    const missingName = run(['create'], { InvoiceInterval: 1 });
    expect(missingName.status).not.toBe(0);
    expect(`${missingName.stderr}${missingName.stdout}`).toMatch(/TemplateName/);
    const unknown = run(['update', '3'], { InvoiceIntervall: 1 });
    expect(unknown.status).not.toBe(0);
    expect(`${unknown.stderr}${unknown.stdout}`).toMatch(/InvoiceIntervall/);
  });

  it('does not let a customer reference update change CustomerNumber (Codex review)', () => {
    const result = withHome((home) =>
      spawnSync(
        process.execPath,
        [CLI_PATH, 'customer-references', 'update', '7', '--input', '-', '--dry-run'],
        {
          encoding: 'utf-8',
          env: env(home),
          input: JSON.stringify({ CustomerNumber: '11', Reference: 'Anna' }),
          timeout: TIMEOUT,
        },
      ),
    );
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toMatch(/CustomerNumber/);
    const help = cli(['customer-references', 'update', '--help']);
    expect(help).toMatch(/JSON with Reference/);
    expect(help).not.toMatch(/CustomerNumber/);
  });

  it('requires --yes for a settings delete when not on a TTY', () => {
    const result = withHome((home) =>
      spawnSync(process.execPath, [CLI_PATH, 'currencies', 'delete', 'USD'], {
        encoding: 'utf-8',
        env: env(home),
        timeout: TIMEOUT,
      }),
    );
    expect(result.status).not.toBe(0);
    expect(`${result.stderr}${result.stdout}`).toContain('Confirmation required');
  });

  it('offers only the writes Fortnox supports per resource', () => {
    const help = (args: string[]) =>
      withHome((home) =>
        spawnSync(process.execPath, [CLI_PATH, ...args, '--help'], {
          encoding: 'utf-8',
          env: env(home),
          timeout: TIMEOUT,
        }),
      );
    const usage = (args: string[]) => help(args).stdout.includes(`Usage: noxctl ${args.join(' ')}`);
    expect(usage(['voucher-series', 'update'])).toBe(true);
    expect(usage(['voucher-series', 'create'])).toBe(true);
    expect(usage(['voucher-series', 'delete'])).toBe(false);
    expect(usage(['terms-of-deliveries', 'create'])).toBe(true);
    expect(usage(['terms-of-deliveries', 'delete'])).toBe(false);
    expect(usage(['predefined-accounts', 'create'])).toBe(false);
    expect(usage(['customer-references', 'delete'])).toBe(true);
  });

  it('previews label, expense, trusted sender and file-connection mutations', () => {
    expect(payloadOf(cli(['labels', 'create', 'Brådskande', '--dry-run']))).toEqual({
      Label: { Description: 'Brådskande' },
    });
    expect(
      payloadOf(
        cli([
          'expenses',
          'create',
          '--code',
          'PARK',
          '--text',
          'Parkering',
          '--account',
          '5810',
          '--dry-run',
        ]),
      ),
    ).toEqual({ Expense: { Code: 'PARK', Text: 'Parkering', Account: 5810 } });
    const trusted = cli(['email-senders', 'add-trusted', 'kvitton@example.com', '--dry-run']);
    expect(trusted).toContain('company-wide');
    expect(payloadOf(trusted)).toEqual({ TrustedSender: { Email: 'kvitton@example.com' } });
    expect(payloadOf(cli(['articles', 'connect-file', 'A1', 'f1', '--dry-run']))).toEqual({
      ArticleFileConnection: { ArticleNumber: 'A1', FileId: 'f1' },
    });
    expect(
      payloadOf(
        cli(['asset-file-connections', 'connect', '7', 'f2', '--name', 'Kvitto', '--dry-run']),
      ),
    ).toEqual({ AssetId: '7', FileId: 'f2', Name: 'Kvitto' });
    expect(
      payloadOf(
        cli(
          ['contract-templates', 'create', '--input', '-', '--dry-run'],
          JSON.stringify({ TemplateName: 'Support', InvoiceInterval: 1 }),
        ),
      ),
    ).toEqual({ ContractTemplate: { TemplateName: 'Support', InvoiceInterval: 1 } });
  });

  it('exposes the read commands', () => {
    for (const command of [
      ['labels', 'list'],
      ['contract-templates', 'get'],
      ['expenses', 'get'],
      ['email-senders', 'list'],
      ['company', 'settings'],
      ['company', 'me'],
      ['company', 'print-templates'],
      ['tax', 'eu-vat-limit'],
      ['vacation-debt-basis'],
      ['articles', 'file-connections'],
      ['articles', 'file-connection'],
      ['asset-file-connections', 'list'],
    ]) {
      const result = withHome((home) =>
        spawnSync(process.execPath, [CLI_PATH, ...command, '--help'], {
          encoding: 'utf-8',
          env: env(home),
          timeout: TIMEOUT,
        }),
      );
      expect(result.status, command.join(' ')).toBe(0);
      expect(result.stdout, command.join(' ')).toContain(`Usage: noxctl ${command.join(' ')}`);
    }
  });
});
