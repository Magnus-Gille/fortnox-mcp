import { describe, expect, it, vi } from 'vitest';
import type { FortnoxTransport } from '../../src/fortnox-client.js';
import { createReferenceDataOperations } from '../../src/operations/reference-data.js';
import { createSetupOperations } from '../../src/operations/setup.js';
import { createFileOperations } from '../../src/operations/files.js';

function fakeTransport() {
  const request = vi.fn();
  return { request, transport: { request } as unknown as FortnoxTransport };
}

type Dynamic = Record<string, (...args: unknown[]) => Promise<unknown>>;

describe('reference data writes (NOX-236)', () => {
  const writes = [
    // operation, method, endpoint (id = 'X/1'), request envelope, response envelope
    ['createCurrency', 'POST', 'currencies', 'Currency', 'Currency'],
    ['updateCurrency', 'PUT', 'currencies/X%2F1', 'Currency', 'Currency'],
    ['createUnit', 'POST', 'units', 'Unit', 'Unit'],
    ['updateUnit', 'PUT', 'units/X%2F1', 'Unit', 'Unit'],
    ['createModeOfPayment', 'POST', 'modesofpayments', 'ModeOfPayment', 'ModeOfPayment'],
    ['updateModeOfPayment', 'PUT', 'modesofpayments/X%2F1', 'ModeOfPayment', 'ModeOfPayment'],
    ['createTermOfPayment', 'POST', 'termsofpayments', 'TermsOfPayment', 'TermsOfPayment'],
    ['updateTermOfPayment', 'PUT', 'termsofpayments/X%2F1', 'TermsOfPayment', 'TermsOfPayment'],
    ['createWayOfDelivery', 'POST', 'wayofdeliveries', 'WayOfDelivery', 'WayOfDelivery'],
    ['updateWayOfDelivery', 'PUT', 'wayofdeliveries/X%2F1', 'WayOfDelivery', 'WayOfDelivery'],
    ['createTermOfDelivery', 'POST', 'termsofdeliveries', 'TermsOfDelivery', 'TermsOfDelivery'],
    [
      'updateTermOfDelivery',
      'PUT',
      'termsofdeliveries/X%2F1',
      'TermsOfDelivery',
      'TermsOfDelivery',
    ],
    ['createVoucherSeries', 'POST', 'voucherseries', 'VoucherSeries', 'VoucherSeries'],
    ['updateVoucherSeries', 'PUT', 'voucherseries/X%2F1', 'VoucherSeries', 'VoucherSeries'],
    [
      'updatePredefinedAccount',
      'PUT',
      'predefinedaccounts/X%2F1',
      'PreDefinedAccount',
      'PreDefinedAccount',
    ],
    [
      'updatePredefinedVoucherSeries',
      'PUT',
      'predefinedvoucherseries/X%2F1',
      'PreDefinedVoucherSeries',
      'PreDefinedVoucherSeries',
    ],
    [
      'createCustomerReference',
      'POST',
      'customerreferences',
      'CustomerReferenceRow',
      'CustomerReference',
    ],
    [
      'updateCustomerReference',
      'PUT',
      'customerreferences/X%2F1',
      'CustomerReferenceRow',
      'CustomerReference',
    ],
  ] as const;

  it.each(writes)(
    '%s sends %s %s wrapped in its envelope',
    async (name, method, endpoint, req, res) => {
      const { request, transport } = fakeTransport();
      const operations = createReferenceDataOperations(transport) as unknown as Dynamic;
      request.mockResolvedValueOnce({ [res]: { Code: 'X' } });
      const fields = { Description: 'Ny' };
      const result = (await (name.startsWith('create')
        ? operations[name]!(fields)
        : operations[name]!('X/1', fields))) as { item: Record<string, unknown> };
      expect(request).toHaveBeenCalledWith(endpoint, { method, body: { [req]: fields } });
      expect(result.item).toEqual({ Code: 'X' });
    },
  );

  const deletes = [
    ['deleteCurrency', 'currencies/X%2F1'],
    ['deleteUnit', 'units/X%2F1'],
    ['deleteModeOfPayment', 'modesofpayments/X%2F1'],
    ['deleteTermOfPayment', 'termsofpayments/X%2F1'],
    ['deleteWayOfDelivery', 'wayofdeliveries/X%2F1'],
    ['deleteCustomerReference', 'customerreferences/X%2F1'],
  ] as const;

  it.each(deletes)('%s sends DELETE %s', async (name, endpoint) => {
    const { request, transport } = fakeTransport();
    const operations = createReferenceDataOperations(transport) as unknown as Dynamic;
    request.mockResolvedValueOnce(undefined);
    await operations[name]!('X/1');
    expect(request).toHaveBeenCalledWith(endpoint, { method: 'DELETE' });
  });

  it('does not expose writes Fortnox does not offer', () => {
    const { transport } = fakeTransport();
    const operations = createReferenceDataOperations(transport) as unknown as Dynamic;
    for (const name of [
      'deleteTermOfDelivery',
      'deleteVoucherSeries',
      'createPredefinedAccount',
      'deletePredefinedAccount',
      'createPredefinedVoucherSeries',
    ]) {
      expect(operations[name]).toBeUndefined();
    }
  });
});

describe('setup families (NOX-236)', () => {
  it('lists, creates, updates and deletes labels', async () => {
    const { request, transport } = fakeTransport();
    const ops = createSetupOperations(transport);
    request.mockResolvedValueOnce({ Labels: [{ Id: 1, Description: 'A' }] });
    expect((await ops.listLabels()).items).toEqual([{ Id: 1, Description: 'A' }]);
    expect(request).toHaveBeenLastCalledWith('labels');

    request.mockResolvedValueOnce({ Label: { Id: 2, Description: 'B' } });
    expect(await ops.createLabel('B')).toEqual({ Id: 2, Description: 'B' });
    expect(request).toHaveBeenLastCalledWith('labels', {
      method: 'POST',
      body: { Label: { Description: 'B' } },
    });

    request.mockResolvedValueOnce({ Label: { Id: 2, Description: 'C' } });
    await ops.updateLabel('2', 'C');
    expect(request).toHaveBeenLastCalledWith('labels/2', {
      method: 'PUT',
      body: { Label: { Description: 'C' } },
    });

    request.mockResolvedValueOnce(undefined);
    await ops.deleteLabel('2');
    expect(request).toHaveBeenLastCalledWith('labels/2', { method: 'DELETE' });
  });

  it('reads and writes contract templates', async () => {
    const { request, transport } = fakeTransport();
    const ops = createSetupOperations(transport);
    request.mockResolvedValueOnce({ ContractTemplates: [{ TemplateNumber: 1 }] });
    expect((await ops.listContractTemplates()).items).toEqual([{ TemplateNumber: 1 }]);
    expect(request).toHaveBeenLastCalledWith('contracttemplates');

    request.mockResolvedValueOnce({ ContractTemplate: { TemplateNumber: 1 } });
    expect(await ops.getContractTemplate('1')).toEqual({ TemplateNumber: 1 });
    expect(request).toHaveBeenLastCalledWith('contracttemplates/1');

    const fields = { TemplateName: 'Support', InvoiceInterval: 1 };
    request.mockResolvedValueOnce({ ContractTemplate: { TemplateNumber: 2 } });
    await ops.createContractTemplate(fields);
    expect(request).toHaveBeenLastCalledWith('contracttemplates', {
      method: 'POST',
      body: { ContractTemplate: fields },
    });

    request.mockResolvedValueOnce({ ContractTemplate: { TemplateNumber: 2 } });
    await ops.updateContractTemplate('2', { Remarks: 'x' });
    expect(request).toHaveBeenLastCalledWith('contracttemplates/2', {
      method: 'PUT',
      body: { ContractTemplate: { Remarks: 'x' } },
    });
  });

  it('reads and creates expenses', async () => {
    const { request, transport } = fakeTransport();
    const ops = createSetupOperations(transport);
    request.mockResolvedValueOnce({ Expenses: [{ Code: 'MIL' }] });
    expect((await ops.listExpenses()).items).toEqual([{ Code: 'MIL' }]);
    expect(request).toHaveBeenLastCalledWith('expenses');

    request.mockResolvedValueOnce({ Expense: { Code: 'MIL' } });
    expect(await ops.getExpense('MIL')).toEqual({ Code: 'MIL' });
    expect(request).toHaveBeenLastCalledWith('expenses/MIL');

    request.mockResolvedValueOnce({ Expense: { Code: 'P' } });
    await ops.createExpense({ Code: 'P', Text: 'Parkering', Account: 5810 });
    expect(request).toHaveBeenLastCalledWith('expenses', {
      method: 'POST',
      body: { Expense: { Code: 'P', Text: 'Parkering', Account: 5810 } },
    });
  });

  it('lists email senders and adds/removes trusted senders', async () => {
    const { request, transport } = fakeTransport();
    const ops = createSetupOperations(transport);
    request.mockResolvedValueOnce({
      EmailSenders: {
        TrustedSenders: [{ Id: 1, Email: 'a@example.com' }],
        RejectedSenders: [{ Id: 2, Email: 'b@example.com' }],
      },
    });
    const senders = await ops.listEmailSenders();
    expect(senders.items).toEqual([
      { Id: 1, Email: 'a@example.com', Status: 'Trusted' },
      { Id: 2, Email: 'b@example.com', Status: 'Rejected' },
    ]);
    expect(request).toHaveBeenLastCalledWith('emailsenders');

    request.mockResolvedValueOnce({ TrustedSender: { Id: 3, Email: 'c@example.com' } });
    expect(await ops.addTrustedEmailSender('c@example.com')).toEqual({
      Id: 3,
      Email: 'c@example.com',
    });
    expect(request).toHaveBeenLastCalledWith('emailsenders/trusted', {
      method: 'POST',
      body: { TrustedSender: { Email: 'c@example.com' } },
    });

    request.mockResolvedValueOnce(undefined);
    await ops.deleteTrustedEmailSender('3');
    expect(request).toHaveBeenLastCalledWith('emailsenders/trusted/3', { method: 'DELETE' });
  });

  it('reads company settings, me, print templates, EU VAT limit and vacation debt basis', async () => {
    const { request, transport } = fakeTransport();
    const ops = createSetupOperations(transport);

    request.mockResolvedValueOnce({ CompanySettings: { Name: 'AB' } });
    expect(await ops.getCompanySettings()).toEqual({ Name: 'AB' });
    expect(request).toHaveBeenLastCalledWith('settings/company');

    request.mockResolvedValueOnce({ Me: { Name: 'Magnus' } });
    expect(await ops.getMe()).toEqual({ Name: 'Magnus' });
    expect(request).toHaveBeenLastCalledWith('me');

    request.mockResolvedValueOnce({ PrintTemplates: [{ Template: 'st' }] });
    expect((await ops.listPrintTemplates({ type: 'invoice' })).items).toEqual([{ Template: 'st' }]);
    expect(request).toHaveBeenLastCalledWith('printtemplates', { params: { type: 'invoice' } });

    request.mockResolvedValueOnce({ EUVatLimitRegulation: { IsOverLimit: false } });
    expect(await ops.getEuVatLimitRegulation({ year: 2026 })).toEqual({ IsOverLimit: false });
    expect(request).toHaveBeenLastCalledWith('euvatlimitregulation', { params: { year: 2026 } });

    request.mockResolvedValueOnce({ VacationDebtBasis: { Year: 2026 } });
    expect(await ops.getVacationDebtBasis(2026, 12)).toEqual({ Year: 2026 });
    expect(request).toHaveBeenLastCalledWith('vacationdebtbasis/2026/12');
  });
});

describe('article and asset file connections (NOX-236)', () => {
  it('lists, gets, creates and deletes article file connections', async () => {
    const { request, transport } = fakeTransport();
    const ops = createFileOperations(transport);

    request.mockResolvedValueOnce({ ArticleFileConnections: [{ FileId: 'f1' }] });
    expect((await ops.listArticleFileConnections({ articleNumber: 'A1' })).items).toEqual([
      { FileId: 'f1' },
    ]);
    expect(request).toHaveBeenLastCalledWith('articlefileconnections', {
      params: { articlenumber: 'A1' },
    });

    request.mockResolvedValueOnce({ ArticleFileConnection: { FileId: 'f1' } });
    expect(await ops.getArticleFileConnection('f1')).toEqual({ FileId: 'f1' });
    expect(request).toHaveBeenLastCalledWith('articlefileconnections/f1');

    request.mockResolvedValueOnce({ ArticleFileConnection: { FileId: 'f1' } });
    await ops.createArticleFileConnection('A1', 'f1');
    expect(request).toHaveBeenLastCalledWith('articlefileconnections', {
      method: 'POST',
      body: { ArticleFileConnection: { ArticleNumber: 'A1', FileId: 'f1' } },
    });

    request.mockResolvedValueOnce(undefined);
    await ops.deleteArticleFileConnection('f1');
    expect(request).toHaveBeenLastCalledWith('articlefileconnections/f1', { method: 'DELETE' });
  });

  it('lists, creates and deletes asset file connections with the unwrapped create body', async () => {
    const { request, transport } = fakeTransport();
    const ops = createFileOperations(transport);

    request.mockResolvedValueOnce({ AssetFileConnections: [{ FileId: 'f2' }] });
    expect((await ops.listAssetFileConnections({ assetId: '7' })).items).toEqual([
      { FileId: 'f2' },
    ]);
    expect(request).toHaveBeenLastCalledWith('assetfileconnections', {
      params: { assetid: '7' },
    });

    request.mockResolvedValueOnce({ AssetId: '7', FileId: 'f2' });
    expect(await ops.createAssetFileConnection('7', 'f2', 'kvitto.pdf')).toEqual({
      AssetId: '7',
      FileId: 'f2',
    });
    expect(request).toHaveBeenLastCalledWith('assetfileconnections', {
      method: 'POST',
      body: { AssetId: '7', FileId: 'f2', Name: 'kvitto.pdf' },
    });

    // Tolerate a wrapped response too, in case Fortnox answers like its other families.
    request.mockResolvedValueOnce({ AssetFileConnection: { AssetId: '7', FileId: 'f3' } });
    expect(await ops.createAssetFileConnection('7', 'f3')).toEqual({ AssetId: '7', FileId: 'f3' });
    expect(request).toHaveBeenLastCalledWith('assetfileconnections', {
      method: 'POST',
      body: { AssetId: '7', FileId: 'f3' },
    });

    request.mockResolvedValueOnce(undefined);
    await ops.deleteAssetFileConnection('f2');
    expect(request).toHaveBeenLastCalledWith('assetfileconnections/f2', { method: 'DELETE' });
  });
});

describe('customer reference rows (live-test finding, NOX-236)', () => {
  it('flattens CustomerReference.CustomerReferenceRows into list items and single rows', async () => {
    const { request, transport } = fakeTransport();
    const operations = createReferenceDataOperations(transport);
    const rows = [
      { Id: 1, CustomerNumber: '10', Reference: 'Anna' },
      { Id: 2, CustomerNumber: '11', Reference: 'Bo' },
    ];
    request.mockResolvedValueOnce({ CustomerReference: { CustomerReferenceRows: rows } });
    expect((await operations.listCustomerReferences()).items).toEqual(rows);

    request.mockResolvedValueOnce({ CustomerReference: { CustomerReferenceRows: [rows[0]] } });
    expect((await operations.getCustomerReference('1')).item).toEqual(rows[0]);

    request.mockResolvedValueOnce({ CustomerReference: { CustomerReferenceRows: [rows[1]] } });
    expect((await operations.createCustomerReference({ CustomerNumber: '11' })).item).toEqual(
      rows[1],
    );
  });
});
