import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { defaultFortnoxOperations, type FortnoxOperations } from '../operations/index.js';
import {
  detailResponse,
  dryRunResponse,
  listResponse,
  requireConfirmation,
  textResponse,
} from '../tool-output.js';
import {
  companySettingsColumns,
  contractTemplateColumns,
  emailSenderColumns,
  euVatLimitColumns,
  expenseColumns,
  labelColumns,
  meColumns,
  printTemplateColumns,
  vacationDebtBasisColumns,
} from '../views.js';

const includeRaw = () => z.boolean().optional().describe('Inkludera rå JSON från Fortnox');
const confirm = (what: string) => z.boolean().optional().describe(`Bekräfta att ${what}`);
const dryRun = () =>
  z.boolean().optional().describe('Visa vad som skulle skickas utan att ändra något i Fortnox');
const CONFIRM_NOTE = 'Kräver confirm: true; använd dryRun: true för att förhandsgranska.';

const contractTemplateRowSchema = z
  .object({
    AccountNumber: z.number().int().optional().describe('Konto'),
    ArticleNumber: z.string().optional().describe('Artikelnummer'),
    CostCenter: z.string().optional().describe('Kostnadsställe'),
    DeliveredQuantity: z.string().optional().describe('Levererat antal'),
    Description: z.string().optional().describe('Beskrivning'),
    Discount: z.number().optional().describe('Rabatt'),
    DiscountType: z.enum(['PERCENT', 'AMOUNT']).optional().describe('Rabattyp'),
    Price: z.number().optional().describe('Pris'),
    Project: z.string().optional().describe('Projekt'),
    Unit: z.string().optional().describe('Enhet'),
  })
  .strict();

const contractTemplateFields = {
  AdministrationFee: z.number().optional().describe('Administrationsavgift'),
  Continuous: z.boolean().optional().describe('Löpande avtal'),
  ContractLength: z.number().int().min(1).max(9999).optional().describe('Avtalslängd (månader)'),
  Freight: z.number().optional().describe('Frakt'),
  InvoiceInterval: z
    .number()
    .int()
    .min(1)
    .max(9999)
    .optional()
    .describe('Faktureringsintervall (månader)'),
  InvoiceRows: z.array(contractTemplateRowSchema).optional().describe('Fakturarader'),
  OurReference: z.string().max(25).optional().describe('Vår referens'),
  PrintTemplate: z.string().optional().describe('Utskriftsmall'),
  Remarks: z.string().max(1024).optional().describe('Anmärkningar'),
  TermsOfDelivery: z.string().optional().describe('Leveransvillkor'),
  TermsOfPayment: z.string().optional().describe('Betalningsvillkor'),
  WayOfDelivery: z.string().optional().describe('Leveranssätt'),
};

/**
 * The ContractTemplate body a create or update accepts, shared with the CLI so
 * --input JSON is validated the same way as the MCP tool. Unknown fields are rejected.
 */
export function contractTemplateBodySchema(mode: 'create' | 'update') {
  return z
    .object({
      TemplateName:
        mode === 'create'
          ? z.string().max(1024).describe('Mallens namn')
          : z.string().max(1024).optional().describe('Mallens namn'),
      ...contractTemplateFields,
    })
    .strict();
}

/**
 * Labels, contract templates, expense codes, trusted email senders and the
 * company-level reads (settings, current user, print templates, EU VAT limit,
 * vacation debt basis). NOX-236.
 */
export function registerSetupTools(
  server: McpServer,
  operations: FortnoxOperations = defaultFortnoxOperations,
): void {
  const {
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
  } = operations;

  // --- labels ---
  server.tool(
    'fortnox_list_labels',
    'Lista etiketter (labels) som kan sättas på dokument i Fortnox. Returnerar: Id, Description.',
    { includeRaw: includeRaw() },
    async ({ includeRaw: raw }) => {
      const result = await listLabels();
      return listResponse(result.items, labelColumns, result.raw, undefined, raw);
    },
  );

  server.tool(
    'fortnox_create_label',
    `Skapa en etikett i Fortnox. Etiketter delas av alla användare i bolaget. ${CONFIRM_NOTE}`,
    {
      Description: z.string().max(25).describe('Etikettens text (max 25 tecken)'),
      confirm: confirm('etiketten ska skapas'),
      dryRun: dryRun(),
      includeRaw: includeRaw(),
    },
    async ({ Description, confirm: confirmed, dryRun: preview, includeRaw: raw }) => {
      const action = `create label ${JSON.stringify(Description)}`;
      if (preview) return dryRunResponse(action, { Label: { Description } });
      if (!confirmed) requireConfirmation(action);
      const label = await createLabel(Description);
      return detailResponse(label, labelColumns, label, raw);
    },
  );

  server.tool(
    'fortnox_update_label',
    `Byt text på en etikett i Fortnox. Ändringen syns på alla dokument som har etiketten. ${CONFIRM_NOTE}`,
    {
      id: z.string().describe('Etikettens Id'),
      Description: z.string().max(25).describe('Ny text (max 25 tecken)'),
      confirm: confirm('etiketten ska uppdateras'),
      dryRun: dryRun(),
      includeRaw: includeRaw(),
    },
    async ({ id, Description, confirm: confirmed, dryRun: preview, includeRaw: raw }) => {
      const action = `update label ${id}`;
      if (preview) return dryRunResponse(action, { Label: { Description } });
      if (!confirmed) requireConfirmation(action);
      const label = await updateLabel(id, Description);
      return detailResponse(label, labelColumns, label, raw);
    },
  );

  server.tool(
    'fortnox_delete_label',
    `Ta bort en etikett i Fortnox. Etiketten och dess kopplingar till dokument tas bort permanent. ${CONFIRM_NOTE}`,
    {
      id: z.string().describe('Etikettens Id'),
      confirm: confirm('etiketten ska tas bort'),
      dryRun: dryRun(),
    },
    async ({ id, confirm: confirmed, dryRun: preview }) => {
      const action = `delete label ${id} and its connections to documents`;
      if (preview) return dryRunResponse(action);
      if (!confirmed) requireConfirmation(action);
      await deleteLabel(id);
      return textResponse(`Label ${id} deleted.`);
    },
  );

  // --- contract templates ---
  server.tool(
    'fortnox_list_contract_templates',
    'Lista avtalsmallar i Fortnox. Returnerar: TemplateNumber, TemplateName, InvoiceInterval, ContractLength.',
    { includeRaw: includeRaw() },
    async ({ includeRaw: raw }) => {
      const result = await listContractTemplates();
      return listResponse(result.items, contractTemplateColumns, result.raw, undefined, raw);
    },
  );

  server.tool(
    'fortnox_get_contract_template',
    'Hämta en avtalsmall från Fortnox.',
    {
      templateNumber: z.string().describe('Avtalsmallens nummer'),
      includeRaw: includeRaw(),
    },
    async ({ templateNumber, includeRaw: raw }) => {
      const template = await getContractTemplate(templateNumber);
      return detailResponse(template, contractTemplateColumns, template, raw);
    },
  );

  server.tool(
    'fortnox_create_contract_template',
    `Skapa en avtalsmall i Fortnox. ${CONFIRM_NOTE}`,
    {
      TemplateName: z.string().max(1024).describe('Mallens namn'),
      ...contractTemplateFields,
      confirm: confirm('avtalsmallen ska skapas'),
      dryRun: dryRun(),
      includeRaw: includeRaw(),
    },
    async ({ confirm: confirmed, dryRun: preview, includeRaw: raw, ...fields }) => {
      const action = `create contract template ${JSON.stringify(fields.TemplateName)}`;
      if (preview) return dryRunResponse(action, { ContractTemplate: fields });
      if (!confirmed) requireConfirmation(action);
      const template = await createContractTemplate(fields);
      return detailResponse(template, contractTemplateColumns, template, raw);
    },
  );

  server.tool(
    'fortnox_update_contract_template',
    `Uppdatera en avtalsmall i Fortnox. Befintliga avtal ändras inte, bara mallen. ${CONFIRM_NOTE}`,
    {
      templateNumber: z.string().describe('Avtalsmallens nummer'),
      TemplateName: z.string().max(1024).optional().describe('Mallens namn'),
      ...contractTemplateFields,
      confirm: confirm('avtalsmallen ska uppdateras'),
      dryRun: dryRun(),
      includeRaw: includeRaw(),
    },
    async ({ templateNumber, confirm: confirmed, dryRun: preview, includeRaw: raw, ...fields }) => {
      const action = `update contract template ${templateNumber}`;
      if (preview) return dryRunResponse(action, { ContractTemplate: fields });
      if (!confirmed) requireConfirmation(action);
      const template = await updateContractTemplate(templateNumber, fields);
      return detailResponse(template, contractTemplateColumns, template, raw);
    },
  );

  // --- expenses ---
  server.tool(
    'fortnox_list_expenses',
    'Lista utläggskoder (lön) i Fortnox. Returnerar: Code, Text, Account.',
    { includeRaw: includeRaw() },
    async ({ includeRaw: raw }) => {
      const result = await listExpenses();
      return listResponse(
        result.items,
        expenseColumns,
        result.raw,
        result.raw.MetaInformation as Record<string, unknown> | undefined,
        raw,
      );
    },
  );

  server.tool(
    'fortnox_get_expense',
    'Hämta en utläggskod (lön) från Fortnox.',
    { code: z.string().describe('Utläggskod'), includeRaw: includeRaw() },
    async ({ code, includeRaw: raw }) => {
      const expense = await getExpense(code);
      return detailResponse(expense, expenseColumns, expense, raw);
    },
  );

  server.tool(
    'fortnox_create_expense',
    `Skapa en utläggskod (lön) i Fortnox. Koden blir valbar för alla anställdas utlägg. ${CONFIRM_NOTE}`,
    {
      Code: z.string().describe('Utläggskod'),
      Text: z.string().describe('Benämning'),
      Account: z.number().int().describe('Konto som utlägget bokförs mot'),
      confirm: confirm('utläggskoden ska skapas'),
      dryRun: dryRun(),
      includeRaw: includeRaw(),
    },
    async ({ confirm: confirmed, dryRun: preview, includeRaw: raw, ...fields }) => {
      const action = `create expense code ${JSON.stringify(fields.Code)}`;
      if (preview) return dryRunResponse(action, { Expense: fields });
      if (!confirmed) requireConfirmation(action);
      const expense = await createExpense(fields);
      return detailResponse(expense, expenseColumns, expense, raw);
    },
  );

  // --- email senders ---
  server.tool(
    'fortnox_list_email_senders',
    'Lista betrodda och avvisade e-postavsändare för Fortnox inkorg. Returnerar: Id, Email, Status (Trusted/Rejected).',
    { includeRaw: includeRaw() },
    async ({ includeRaw: raw }) => {
      const result = await listEmailSenders();
      return listResponse(result.items, emailSenderColumns, result.raw, undefined, raw);
    },
  );

  server.tool(
    'fortnox_create_trusted_email_sender',
    `Lägg till en betrodd e-postavsändare. Ändringen gäller hela bolaget: e-post från adressen släpps in i Fortnox inkorg utan granskning, vilket påverkar säkerheten. ${CONFIRM_NOTE}`,
    {
      Email: z.string().describe('E-postadress som ska betros'),
      confirm: confirm('avsändaren ska betros'),
      dryRun: dryRun(),
      includeRaw: includeRaw(),
    },
    async ({ Email, confirm: confirmed, dryRun: preview, includeRaw: raw }) => {
      const action = `trust email sender ${JSON.stringify(Email)} for the company inbox (company-wide security setting)`;
      if (preview) return dryRunResponse(action, { TrustedSender: { Email } });
      if (!confirmed) requireConfirmation(action);
      const sender = await addTrustedEmailSender(Email);
      return detailResponse(sender, emailSenderColumns, sender, raw);
    },
  );

  server.tool(
    'fortnox_delete_trusted_email_sender',
    `Ta bort en betrodd e-postavsändare. Ändringen gäller hela bolaget. ${CONFIRM_NOTE}`,
    {
      id: z.string().describe('Avsändarens Id (från fortnox_list_email_senders)'),
      confirm: confirm('avsändaren ska tas bort'),
      dryRun: dryRun(),
    },
    async ({ id, confirm: confirmed, dryRun: preview }) => {
      const action = `remove trusted email sender ${id} (company-wide security setting)`;
      if (preview) return dryRunResponse(action);
      if (!confirmed) requireConfirmation(action);
      await deleteTrustedEmailSender(id);
      return textResponse(`Trusted email sender ${id} removed.`);
    },
  );

  // --- company-level reads ---
  server.tool(
    'fortnox_get_company_settings',
    'Hämta bolagets inställningar från Fortnox: namn, organisationsnummer, momsnummer, adresser, bankgiro/plusgiro, IBAN, F-skatt.',
    { includeRaw: includeRaw() },
    async ({ includeRaw: raw }) => {
      const settings = await getCompanySettings();
      return detailResponse(settings, companySettingsColumns, settings, raw);
    },
  );

  server.tool(
    'fortnox_get_me',
    'Hämta information om den Fortnox-användare som åtkomsttoken tillhör: Id, namn, e-post, språk, systemadministratör.',
    { includeRaw: includeRaw() },
    async ({ includeRaw: raw }) => {
      const me = await getMe();
      return detailResponse(me, meColumns, me, raw);
    },
  );

  server.tool(
    'fortnox_list_print_templates',
    'Lista utskriftsmallar i Fortnox. Returnerar: Template, Name.',
    {
      type: z
        .string()
        .optional()
        .describe('Filtrera på dokumenttyp, t.ex. invoice, offer, order, cashinvoice, reminder'),
      includeRaw: includeRaw(),
    },
    async ({ type, includeRaw: raw }) => {
      const result = await listPrintTemplates({ type });
      return listResponse(result.items, printTemplateColumns, result.raw, undefined, raw);
    },
  );

  server.tool(
    'fortnox_get_eu_vat_limit',
    'Hämta bolagets försäljning mot EU:s tröskelvärde för distansförsäljning (moms) för ett år: gräns, total exkl. moms och om gränsen är överskriden.',
    {
      year: z.number().int().optional().describe('År (standard: innevarande år)'),
      includeRaw: includeRaw(),
    },
    async ({ year, includeRaw: raw }) => {
      const regulation = await getEuVatLimitRegulation({ year });
      return detailResponse(regulation, euVatLimitColumns, regulation, raw);
    },
  );

  server.tool(
    'fortnox_get_vacation_debt_basis',
    'Hämta underlaget för semesterlöneskuld för en bokförd månad (lön). Kräver lönebehörighet. Använd includeRaw för per-anställd-rader.',
    {
      year: z.number().int().describe('År'),
      month: z.number().int().min(1).max(12).describe('Månad (1-12)'),
      includeRaw: includeRaw(),
    },
    async ({ year, month, includeRaw: raw }) => {
      const basis = await getVacationDebtBasis(year, month);
      return detailResponse(basis, vacationDebtBasisColumns, basis, raw);
    },
  );
}
