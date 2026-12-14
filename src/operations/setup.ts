import { defaultFortnoxTransport, type FortnoxTransport } from '../fortnox-client.js';
import { pathSegment } from '../identifiers.js';

type Row = Record<string, unknown>;

export interface SetupListResult {
  items: Row[];
  raw: Row;
}

function listResult(raw: Row | undefined, key: string): SetupListResult {
  const response = raw ?? {};
  const value = response[key];
  return {
    items: Array.isArray(value) ? (value as Row[]) : value ? [value as Row] : [],
    raw: response,
  };
}

const single = (raw: Row | undefined, key: string): Row => ((raw ?? {})[key] ?? {}) as Row;

/**
 * Small setup and company-level families: labels, contract templates, expense
 * codes, trusted email senders, company settings, the current user, print
 * templates, the EU VAT limit and the vacation debt basis (NOX-236).
 */
export function createSetupOperations(transport: FortnoxTransport) {
  // --- labels (document tags) ---
  async function listLabels(): Promise<SetupListResult> {
    return listResult(await transport.request<Row>('labels'), 'Labels');
  }

  async function createLabel(description: string): Promise<Row> {
    const raw = await transport.request<Row>('labels', {
      method: 'POST',
      body: { Label: { Description: description } },
    });
    return single(raw, 'Label');
  }

  async function updateLabel(id: string, description: string): Promise<Row> {
    const raw = await transport.request<Row>(`labels/${pathSegment('label id', id)}`, {
      method: 'PUT',
      body: { Label: { Description: description } },
    });
    return single(raw, 'Label');
  }

  async function deleteLabel(id: string): Promise<void> {
    await transport.request(`labels/${pathSegment('label id', id)}`, { method: 'DELETE' });
  }

  // --- contract templates ---
  async function listContractTemplates(): Promise<SetupListResult> {
    return listResult(await transport.request<Row>('contracttemplates'), 'ContractTemplates');
  }

  async function getContractTemplate(templateNumber: string): Promise<Row> {
    const raw = await transport.request<Row>(
      `contracttemplates/${pathSegment('template number', templateNumber)}`,
    );
    return single(raw, 'ContractTemplate');
  }

  async function createContractTemplate(fields: Row): Promise<Row> {
    const raw = await transport.request<Row>('contracttemplates', {
      method: 'POST',
      body: { ContractTemplate: fields },
    });
    return single(raw, 'ContractTemplate');
  }

  async function updateContractTemplate(templateNumber: string, fields: Row): Promise<Row> {
    const raw = await transport.request<Row>(
      `contracttemplates/${pathSegment('template number', templateNumber)}`,
      { method: 'PUT', body: { ContractTemplate: fields } },
    );
    return single(raw, 'ContractTemplate');
  }

  // --- expenses (payroll expense codes) ---
  async function listExpenses(): Promise<SetupListResult> {
    return listResult(await transport.request<Row>('expenses'), 'Expenses');
  }

  async function getExpense(code: string): Promise<Row> {
    const raw = await transport.request<Row>(`expenses/${pathSegment('expense code', code)}`);
    return single(raw, 'Expense');
  }

  async function createExpense(fields: { Code: string; Text: string; Account: number }) {
    const raw = await transport.request<Row>('expenses', {
      method: 'POST',
      body: { Expense: fields },
    });
    return single(raw, 'Expense');
  }

  // --- email senders ---
  async function listEmailSenders(): Promise<SetupListResult> {
    const raw = (await transport.request<Row>('emailsenders')) ?? {};
    const senders = (raw.EmailSenders ?? {}) as Row;
    const tag = (entries: unknown, Status: 'Trusted' | 'Rejected') =>
      (Array.isArray(entries) ? (entries as Row[]) : []).map((entry) => ({ ...entry, Status }));
    return {
      items: [
        ...tag(senders.TrustedSenders, 'Trusted'),
        ...tag(senders.RejectedSenders, 'Rejected'),
      ],
      raw,
    };
  }

  async function addTrustedEmailSender(email: string): Promise<Row> {
    const raw = await transport.request<Row>('emailsenders/trusted', {
      method: 'POST',
      body: { TrustedSender: { Email: email } },
    });
    return single(raw, 'TrustedSender');
  }

  async function deleteTrustedEmailSender(id: string): Promise<void> {
    await transport.request(`emailsenders/trusted/${pathSegment('email sender id', id)}`, {
      method: 'DELETE',
    });
  }

  // --- company-level reads ---
  async function getCompanySettings(): Promise<Row> {
    return single(await transport.request<Row>('settings/company'), 'CompanySettings');
  }

  async function getMe(): Promise<Row> {
    return single(await transport.request<Row>('me'), 'Me');
  }

  async function listPrintTemplates(params: { type?: string } = {}): Promise<SetupListResult> {
    const raw = await transport.request<Row>('printtemplates', { params: { type: params.type } });
    return listResult(raw, 'PrintTemplates');
  }

  async function getEuVatLimitRegulation(params: { year?: number } = {}): Promise<Row> {
    const raw = await transport.request<Row>('euvatlimitregulation', {
      params: { year: params.year },
    });
    return single(raw, 'EUVatLimitRegulation');
  }

  async function getVacationDebtBasis(year: number, month: number): Promise<Row> {
    const raw = await transport.request<Row>(
      `vacationdebtbasis/${pathSegment('year', String(year))}/${pathSegment('month', String(month))}`,
    );
    return single(raw, 'VacationDebtBasis');
  }

  return {
    listLabels,
    createLabel,
    updateLabel,
    deleteLabel,
    listContractTemplates,
    getContractTemplate,
    createContractTemplate,
    updateContractTemplate,
    listExpenses,
    getExpense,
    createExpense,
    listEmailSenders,
    addTrustedEmailSender,
    deleteTrustedEmailSender,
    getCompanySettings,
    getMe,
    listPrintTemplates,
    getEuVatLimitRegulation,
    getVacationDebtBasis,
  };
}

export const setupOperations = createSetupOperations(defaultFortnoxTransport);
