import { z, type ZodRawShape, type ZodType } from 'zod';

/**
 * Writes to shared setup data (NOX-236). Every one of these changes a register
 * the whole company uses, so each tool requires confirm: true, offers dryRun and
 * says in its description what the change reaches.
 */
export interface ReferenceWriteToolDefinition {
  /** Singular tool suffix, e.g. `currency` -> fortnox_create_currency. */
  id: string;
  /** Swedish singular noun with article, e.g. "en valuta". */
  swedishName: string;
  /** English noun for dry-run and confirmation texts. */
  englishName: string;
  /** Envelope Fortnox expects around the request body (shown in dry runs). */
  requestKey: string;
  /** Path identifier for update and delete. */
  identifier: { field: string; description: string };
  /** What the change reaches, in Swedish; appended to every description. */
  impact: string;
  /** Body fields. The path identifier is never part of an update body. */
  fields: ZodRawShape;
  /** Body fields required on create (also used as the create identifier label). */
  createRequired?: readonly string[];
  /** Body fields required on update. */
  updateRequired?: readonly string[];
  /** Field that is the identifier inside a create body (excluded from update). */
  bodyIdentifier?: string;
  /** Body fields Fortnox does not allow an update to change. */
  immutableOnUpdate?: readonly string[];
  create?: string;
  update?: string;
  delete?: string;
}

const text = (description: string, max?: number) =>
  (max ? z.string().max(max) : z.string()).describe(description);

export const REFERENCE_WRITE_DEFINITIONS: readonly ReferenceWriteToolDefinition[] = [
  {
    id: 'currency',
    swedishName: 'en valuta',
    englishName: 'currency',
    requestKey: 'Currency',
    identifier: { field: 'code', description: 'Valutakod, t.ex. USD' },
    impact: 'valutan och dess kurser används av alla dokument i den valutan',
    bodyIdentifier: 'Code',
    fields: {
      Code: text('Valutakod, t.ex. USD'),
      Description: text('Beskrivning'),
      BuyRate: z.number().describe('Köpkurs'),
      SellRate: z.number().describe('Säljkurs'),
      Unit: z.number().describe('Enhet (antal valutaenheter per kurs)'),
      Date: z.string().describe('Kursdatum (ÅÅÅÅ-MM-DD)'),
      IsAutomatic: z.boolean().describe('Hämta kurser automatiskt'),
    },
    createRequired: ['Code', 'Description'],
    create: 'createCurrency',
    update: 'updateCurrency',
    delete: 'deleteCurrency',
  },
  {
    id: 'unit',
    swedishName: 'en enhet',
    englishName: 'unit',
    requestKey: 'Unit',
    identifier: { field: 'code', description: 'Enhetskod' },
    impact: 'enheten används på artiklar och dokumentrader i hela bolaget',
    bodyIdentifier: 'Code',
    fields: {
      Code: text('Enhetskod', 20),
      Description: text('Beskrivning', 100),
      CodeEnglish: text('Engelsk enhetskod', 100),
    },
    createRequired: ['Code', 'Description'],
    create: 'createUnit',
    update: 'updateUnit',
    delete: 'deleteUnit',
  },
  {
    id: 'mode_of_payment',
    swedishName: 'ett betalsätt',
    englishName: 'mode of payment',
    requestKey: 'ModeOfPayment',
    identifier: { field: 'code', description: 'Kod för betalsättet' },
    impact: 'betalsättet styr vilket konto inbetalningar bokförs mot i hela bolaget',
    bodyIdentifier: 'Code',
    fields: {
      Code: text('Kod för betalsättet'),
      Description: text('Beskrivning'),
      AccountNumber: text('Konto som betalningar bokförs mot (4 siffror)', 4),
    },
    createRequired: ['Code', 'AccountNumber'],
    create: 'createModeOfPayment',
    update: 'updateModeOfPayment',
    delete: 'deleteModeOfPayment',
  },
  {
    id: 'term_of_payment',
    swedishName: 'ett betalningsvillkor',
    englishName: 'term of payment',
    requestKey: 'TermsOfPayment',
    identifier: { field: 'code', description: 'Kod för betalningsvillkoret' },
    impact: 'villkoret används av kunder, leverantörer och nya fakturor i hela bolaget',
    bodyIdentifier: 'Code',
    fields: {
      Code: text('Kod för betalningsvillkoret', 25),
      Description: text('Beskrivning'),
    },
    createRequired: ['Code', 'Description'],
    create: 'createTermOfPayment',
    update: 'updateTermOfPayment',
    delete: 'deleteTermOfPayment',
  },
  {
    id: 'way_of_delivery',
    swedishName: 'ett leveranssätt',
    englishName: 'way of delivery',
    requestKey: 'WayOfDelivery',
    identifier: { field: 'code', description: 'Kod för leveranssättet' },
    impact: 'leveranssättet används av kunder och dokument i hela bolaget',
    bodyIdentifier: 'Code',
    fields: {
      Code: text('Kod för leveranssättet', 50),
      Description: text('Beskrivning', 100),
      DescriptionEnglish: text('Engelsk beskrivning', 100),
    },
    createRequired: ['Code'],
    create: 'createWayOfDelivery',
    update: 'updateWayOfDelivery',
    delete: 'deleteWayOfDelivery',
  },
  {
    id: 'term_of_delivery',
    swedishName: 'ett leveransvillkor',
    englishName: 'term of delivery',
    requestKey: 'TermsOfDelivery',
    identifier: { field: 'code', description: 'Kod för leveransvillkoret' },
    impact: 'villkoret används av kunder och dokument i hela bolaget',
    bodyIdentifier: 'Code',
    fields: {
      Code: text('Kod för leveransvillkoret', 20),
      Description: text('Beskrivning', 200),
      DescriptionEnglish: text('Engelsk beskrivning', 100),
    },
    createRequired: ['Code', 'Description'],
    create: 'createTermOfDelivery',
    update: 'updateTermOfDelivery',
  },
  {
    id: 'voucher_series',
    swedishName: 'en verifikationsserie',
    englishName: 'voucher series',
    requestKey: 'VoucherSeries',
    identifier: { field: 'code', description: 'Seriekod, t.ex. A' },
    impact: 'serien och dess nästa verifikationsnummer gäller all bokföring i serien',
    bodyIdentifier: 'Code',
    fields: {
      Code: text('Seriekod', 10),
      Description: text('Beskrivning', 200),
      Manual: z.boolean().describe('Serien får användas för manuella verifikationer'),
      NextVoucherNumber: z.number().int().describe('Nästa verifikationsnummer'),
      Year: z.number().int().describe('Räkenskapsårets id'),
    },
    createRequired: ['Code'],
    create: 'createVoucherSeries',
    update: 'updateVoucherSeries',
  },
  {
    id: 'predefined_account',
    swedishName: 'ett fördefinierat konto',
    englishName: 'predefined account',
    requestKey: 'PreDefinedAccount',
    identifier: { field: 'name', description: 'Namn på det fördefinierade kontot, t.ex. BG' },
    impact:
      'Fortnox bokför automatiskt mot kontot i hela bolaget (t.ex. bank, moms, kundfordringar)',
    fields: {
      Account: z.number().int().min(1000).max(9999).describe('Kontonummer'),
    },
    updateRequired: ['Account'],
    update: 'updatePredefinedAccount',
  },
  {
    id: 'predefined_voucher_series',
    swedishName: 'en fördefinierad verifikationsserie',
    englishName: 'predefined voucher series',
    requestKey: 'PreDefinedVoucherSeries',
    identifier: { field: 'name', description: 'Namn på den fördefinierade serien, t.ex. INVOICE' },
    impact: 'styr vilken serie Fortnox bokför automatiska verifikationer i för hela bolaget',
    fields: {
      VoucherSeries: text('Seriekod (en bokstav)', 1),
    },
    updateRequired: ['VoucherSeries'],
    update: 'updatePredefinedVoucherSeries',
  },
  {
    id: 'customer_reference',
    swedishName: 'en kundreferens',
    englishName: 'customer reference',
    requestKey: 'CustomerReferenceRow',
    identifier: { field: 'rowId', description: 'Kundreferensens rad-ID' },
    impact: 'referensen blir valbar för kunden i hela bolaget',
    fields: {
      CustomerNumber: text('Kundnummer'),
      Reference: text('Referens'),
    },
    createRequired: ['CustomerNumber', 'Reference'],
    immutableOnUpdate: ['CustomerNumber'],
    create: 'createCustomerReference',
    update: 'updateCustomerReference',
    delete: 'deleteCustomerReference',
  },
];

export function shapeWith(
  fields: ZodRawShape,
  required: readonly string[] = [],
  omit?: string | readonly string[],
): ZodRawShape {
  const omitted: readonly (string | undefined)[] = Array.isArray(omit)
    ? omit
    : [omit as string | undefined];
  const shape: Record<string, ZodType> = {};
  for (const [key, schema] of Object.entries(fields)) {
    if (omitted.includes(key)) continue;
    const field = schema as ZodType;
    shape[key] = required.includes(key) ? field : field.optional();
  }
  return shape;
}

/**
 * The body schema a create or update accepts, shared by the MCP tools and the
 * CLI so both validate --input JSON the same way. Unknown fields are rejected.
 */
export function referenceWriteBodySchema(
  definition: ReferenceWriteToolDefinition,
  mode: 'create' | 'update',
) {
  return z
    .object(
      mode === 'create'
        ? shapeWith(definition.fields, definition.createRequired)
        : shapeWith(definition.fields, definition.updateRequired, [
            ...(definition.bodyIdentifier ? [definition.bodyIdentifier] : []),
            ...(definition.immutableOnUpdate ?? []),
          ]),
    )
    .strict();
}
