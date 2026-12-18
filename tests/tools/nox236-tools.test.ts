import { afterEach, describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../../src/index.js';

vi.mock('../../src/auth.js', () => ({
  getValidToken: vi.fn().mockResolvedValue('mock-token'),
  getResolvedProfile: vi.fn().mockReturnValue('default'),
}));

async function setup(options: Parameters<typeof createServer>[0] = undefined) {
  const server = createServer(options);
  const client = new Client({ name: 'nox236-test', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return { server, client };
}

function textOf(result: Awaited<ReturnType<Client['callTool']>>): string {
  return (result.content as { type: string; text: string }[])[0]?.text ?? '';
}

function mockFetch(response: unknown) {
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    text: () => Promise.resolve(response === undefined ? '' : JSON.stringify(response)),
  });
}

function fetchCalls(): [string, RequestInit][] {
  return (global.fetch as ReturnType<typeof vi.fn>).mock.calls as [string, RequestInit][];
}

const READ_TOOLS = [
  'fortnox_list_labels',
  'fortnox_list_contract_templates',
  'fortnox_get_contract_template',
  'fortnox_list_expenses',
  'fortnox_get_expense',
  'fortnox_list_email_senders',
  'fortnox_get_company_settings',
  'fortnox_get_me',
  'fortnox_list_print_templates',
  'fortnox_get_eu_vat_limit',
  'fortnox_get_vacation_debt_basis',
  'fortnox_list_article_file_connections',
  'fortnox_get_article_file_connection',
  'fortnox_list_asset_file_connections',
];

const MUTATION_TOOLS = [
  'fortnox_create_currency',
  'fortnox_update_currency',
  'fortnox_delete_currency',
  'fortnox_create_unit',
  'fortnox_update_unit',
  'fortnox_delete_unit',
  'fortnox_create_mode_of_payment',
  'fortnox_update_mode_of_payment',
  'fortnox_delete_mode_of_payment',
  'fortnox_create_term_of_payment',
  'fortnox_update_term_of_payment',
  'fortnox_delete_term_of_payment',
  'fortnox_create_way_of_delivery',
  'fortnox_update_way_of_delivery',
  'fortnox_delete_way_of_delivery',
  'fortnox_create_term_of_delivery',
  'fortnox_update_term_of_delivery',
  'fortnox_create_voucher_series',
  'fortnox_update_voucher_series',
  'fortnox_update_predefined_account',
  'fortnox_update_predefined_voucher_series',
  'fortnox_create_customer_reference',
  'fortnox_update_customer_reference',
  'fortnox_delete_customer_reference',
  'fortnox_create_label',
  'fortnox_update_label',
  'fortnox_delete_label',
  'fortnox_create_contract_template',
  'fortnox_update_contract_template',
  'fortnox_create_expense',
  'fortnox_create_trusted_email_sender',
  'fortnox_delete_trusted_email_sender',
  'fortnox_create_article_file_connection',
  'fortnox_delete_article_file_connection',
  'fortnox_create_asset_file_connection',
  'fortnox_delete_asset_file_connection',
];

describe('NOX-236 MCP tools', () => {
  afterEach(() => vi.restoreAllMocks());

  it('registers 50 operations as tools: read tools without and mutations with confirm/dryRun', async () => {
    const { client } = await setup();
    const tools = (await client.listTools()).tools;
    const byName = new Map(tools.map((tool) => [tool.name, tool]));
    for (const name of READ_TOOLS) {
      const properties = Object.keys(byName.get(name)?.inputSchema.properties ?? {});
      expect(byName.has(name), name).toBe(true);
      expect(properties).not.toContain('confirm');
    }
    for (const name of MUTATION_TOOLS) {
      const tool = byName.get(name);
      expect(tool, name).toBeDefined();
      expect(Object.keys(tool!.inputSchema.properties ?? {})).toEqual(
        expect.arrayContaining(['confirm', 'dryRun']),
      );
      expect(tool!.description).toMatch(/[åäö]|Skapa|Uppdatera|Ta bort|Koppla/);
    }
  });

  it('marks company-wide settings writes as such in their descriptions', async () => {
    const { client } = await setup();
    const tools = (await client.listTools()).tools;
    for (const name of [
      'fortnox_update_currency',
      'fortnox_delete_mode_of_payment',
      'fortnox_update_voucher_series',
      'fortnox_update_predefined_account',
      'fortnox_create_trusted_email_sender',
    ]) {
      expect(tools.find((tool) => tool.name === name)?.description).toContain('hela bolaget');
    }
  });

  it('does not register the mutation tools on a read-only server', async () => {
    const { client } = await setup({ readOnly: true });
    const names = (await client.listTools()).tools.map(({ name }) => name);
    for (const name of MUTATION_TOOLS) expect(names).not.toContain(name);
    expect(names).toContain('fortnox_get_company_settings');
  });

  it('previews a settings update without contacting Fortnox', async () => {
    global.fetch = vi.fn();
    const { client } = await setup();
    const result = await client.callTool({
      name: 'fortnox_update_term_of_payment',
      arguments: { code: '30', Description: '30 dagar netto', dryRun: true },
    });
    expect(global.fetch).not.toHaveBeenCalled();
    const text = textOf(result);
    expect(text).toContain('Dry run');
    expect(text).toContain('company-wide');
    expect(text).toContain('"TermsOfPayment"');
    expect(text).toContain('30 dagar netto');
  });

  it('refuses a settings delete without confirm', async () => {
    global.fetch = vi.fn();
    const { client } = await setup();
    const result = await client.callTool({
      name: 'fortnox_delete_currency',
      arguments: { code: 'USD' },
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain('Confirmation required');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('creates a unit with confirm and sends the wrapped payload', async () => {
    mockFetch({ Unit: { Code: 'tim', Description: 'Timme' } });
    const { client } = await setup();
    const result = await client.callTool({
      name: 'fortnox_create_unit',
      arguments: { Code: 'tim', Description: 'Timme', confirm: true },
    });
    expect(result.isError).toBeFalsy();
    const [url, init] = fetchCalls()[0]!;
    expect(url).toContain('/3/units');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ Unit: { Code: 'tim', Description: 'Timme' } });
    expect(textOf(result)).toContain('Timme');
  });

  it('updates a predefined account by name', async () => {
    mockFetch({ PreDefinedAccount: { Name: 'BG', Account: 1930 } });
    const { client } = await setup();
    await client.callTool({
      name: 'fortnox_update_predefined_account',
      arguments: { name: 'BG', Account: 1930, confirm: true },
    });
    const [url, init] = fetchCalls()[0]!;
    expect(url).toContain('/3/predefinedaccounts/BG');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(String(init.body))).toEqual({ PreDefinedAccount: { Account: 1930 } });
  });

  it('adds a trusted email sender only after confirmation', async () => {
    global.fetch = vi.fn();
    const { client } = await setup();
    const refused = await client.callTool({
      name: 'fortnox_create_trusted_email_sender',
      arguments: { Email: 'kvitton@example.com' },
    });
    expect(refused.isError).toBe(true);
    expect(global.fetch).not.toHaveBeenCalled();

    mockFetch({ TrustedSender: { Id: 5, Email: 'kvitton@example.com' } });
    await client.callTool({
      name: 'fortnox_create_trusted_email_sender',
      arguments: { Email: 'kvitton@example.com', confirm: true },
    });
    const [url, init] = fetchCalls()[0]!;
    expect(url).toContain('/3/emailsenders/trusted');
    expect(JSON.parse(String(init.body))).toEqual({
      TrustedSender: { Email: 'kvitton@example.com' },
    });
  });

  it('lists labels and email senders', async () => {
    mockFetch({ Labels: [{ Id: 1, Description: 'Brådskande' }] });
    const { client } = await setup();
    expect(textOf(await client.callTool({ name: 'fortnox_list_labels', arguments: {} }))).toContain(
      'Brådskande',
    );

    mockFetch({
      EmailSenders: {
        TrustedSenders: [{ Id: 1, Email: 'a@example.com' }],
        RejectedSenders: [{ Id: 2, Email: 'spam@example.com' }],
      },
    });
    const senders = textOf(
      await client.callTool({ name: 'fortnox_list_email_senders', arguments: {} }),
    );
    expect(senders).toContain('a@example.com');
    expect(senders).toContain('Rejected');
  });

  it('reads the vacation debt basis for a year and month', async () => {
    mockFetch({ VacationDebtBasis: { Year: 2026, Month: 11 } });
    const { client } = await setup();
    await client.callTool({
      name: 'fortnox_get_vacation_debt_basis',
      arguments: { year: 2026, month: 11 },
    });
    expect(fetchCalls()[0]![0]).toContain('/3/vacationdebtbasis/2026/11');
  });

  it('connects a file to an article and previews an asset file connection', async () => {
    mockFetch({ ArticleFileConnection: { ArticleNumber: 'A1', FileId: 'f1' } });
    const { client } = await setup();
    await client.callTool({
      name: 'fortnox_create_article_file_connection',
      arguments: { articleNumber: 'A1', fileId: 'f1', confirm: true },
    });
    expect(JSON.parse(String(fetchCalls()[0]![1].body))).toEqual({
      ArticleFileConnection: { ArticleNumber: 'A1', FileId: 'f1' },
    });

    global.fetch = vi.fn();
    const preview = await client.callTool({
      name: 'fortnox_create_asset_file_connection',
      arguments: { assetId: '7', fileId: 'f2', dryRun: true },
    });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(textOf(preview)).toContain('"AssetId": "7"');
  });
});

describe('customer reference table (live-test finding)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows the nested reference rows instead of an empty Code/Name table', async () => {
    mockFetch({
      CustomerReference: {
        CustomerReferenceRows: [{ Id: 7, CustomerNumber: '10', Reference: 'Anna Andersson' }],
      },
    });
    const { client } = await setup();
    const text = textOf(
      await client.callTool({ name: 'fortnox_list_customer_references', arguments: {} }),
    );
    expect(text).toContain('Anna Andersson');
    expect(text).toContain('CustomerNumber');
  });

  it('lists every reference row with all: true (Codex review)', async () => {
    mockFetch({
      CustomerReference: {
        CustomerReferenceRows: [
          { Id: 7, CustomerNumber: '10', Reference: 'Anna Andersson' },
          { Id: 8, CustomerNumber: '11', Reference: 'Bo Berg' },
        ],
      },
      MetaInformation: { '@TotalPages': 1, '@CurrentPage': 1, '@TotalResources': 2 },
    });
    const { client } = await setup();
    const result = await client.callTool({
      name: 'fortnox_list_customer_references',
      arguments: { all: true },
    });
    expect(result.isError).not.toBe(true);
    const text = textOf(result);
    expect(text).toContain('Anna Andersson');
    expect(text).toContain('Bo Berg');
  });

  it('does not offer CustomerNumber on a customer reference update (Codex review)', async () => {
    const { client } = await setup();
    const { tools } = await client.listTools();
    const update = tools.find(({ name }) => name === 'fortnox_update_customer_reference');
    expect(update).toBeDefined();
    expect(Object.keys(update!.inputSchema.properties ?? {})).not.toContain('CustomerNumber');
  });
});
