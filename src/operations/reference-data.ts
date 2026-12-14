import { defaultFortnoxTransport, type FortnoxTransport } from '../fortnox-client.js';
import { pathSegment } from '../identifiers.js';

export interface ListReferenceParams {
  page?: number;
  limit?: number;
  all?: boolean;
}

interface ReferenceDefinition {
  endpoint: string;
  listKey: string;
  singleKey?: string;
}

function createReferenceReader(transport: FortnoxTransport, definition: ReferenceDefinition) {
  async function list(params: ListReferenceParams = {}) {
    if (params.all) {
      const { items, totalResources } = await transport.fetchAllPages<Record<string, unknown>>(
        definition.endpoint,
        definition.listKey,
      );
      return {
        items,
        raw: {
          [definition.listKey]: items,
          MetaInformation: {
            '@TotalResources': totalResources,
            '@TotalPages': 1,
            '@CurrentPage': 1,
          },
        },
      };
    }
    const raw = await transport.request<Record<string, unknown>>(definition.endpoint, {
      params: { page: params.page || 1, limit: params.limit || 100 },
    });
    const value = raw[definition.listKey];
    return { items: Array.isArray(value) ? value : value ? [value] : [], raw };
  }

  async function get(identifier: string) {
    if (!definition.singleKey) throw new Error(`${definition.endpoint} has no get operation`);
    const raw = await transport.request<Record<string, unknown>>(
      `${definition.endpoint}/${pathSegment('identifier', identifier)}`,
    );
    return { item: (raw[definition.singleKey] ?? {}) as Record<string, unknown>, raw };
  }

  return { list, get };
}

interface ReferenceWriteDefinition {
  endpoint: string;
  /** Envelope Fortnox expects around the request body. */
  requestKey: string;
  /** Envelope Fortnox answers with. */
  responseKey: string;
}

export interface ReferenceWriteResult {
  item: Record<string, unknown>;
  raw: Record<string, unknown>;
}

function createReferenceWriter(transport: FortnoxTransport, definition: ReferenceWriteDefinition) {
  const path = (identifier: string) =>
    `${definition.endpoint}/${pathSegment('identifier', identifier)}`;
  const unwrap = (raw: Record<string, unknown> | undefined): ReferenceWriteResult => {
    const response = raw ?? {};
    return {
      item: (response[definition.responseKey] ?? {}) as Record<string, unknown>,
      raw: response,
    };
  };

  async function create(fields: Record<string, unknown>) {
    return unwrap(
      await transport.request<Record<string, unknown>>(definition.endpoint, {
        method: 'POST',
        body: { [definition.requestKey]: fields },
      }),
    );
  }

  async function update(identifier: string, fields: Record<string, unknown>) {
    return unwrap(
      await transport.request<Record<string, unknown>>(path(identifier), {
        method: 'PUT',
        body: { [definition.requestKey]: fields },
      }),
    );
  }

  async function remove(identifier: string): Promise<void> {
    await transport.request(path(identifier), { method: 'DELETE' });
  }

  return { create, update, remove };
}

const writer = (endpoint: string, key: string, requestKey = key): ReferenceWriteDefinition => ({
  endpoint,
  requestKey,
  responseKey: key,
});

export function createReferenceDataOperations(transport: FortnoxTransport) {
  const currencies = createReferenceReader(transport, {
    endpoint: 'currencies',
    listKey: 'Currencies',
    singleKey: 'Currency',
  });
  const units = createReferenceReader(transport, {
    endpoint: 'units',
    listKey: 'Units',
    singleKey: 'Unit',
  });
  const modesOfPayments = createReferenceReader(transport, {
    endpoint: 'modesofpayments',
    listKey: 'ModesOfPayments',
    singleKey: 'ModeOfPayment',
  });
  const termsOfDeliveries = createReferenceReader(transport, {
    endpoint: 'termsofdeliveries',
    listKey: 'TermsOfDeliveries',
    singleKey: 'TermsOfDelivery',
  });
  const termsOfPayments = createReferenceReader(transport, {
    endpoint: 'termsofpayments',
    listKey: 'TermsOfPayments',
    singleKey: 'TermsOfPayment',
  });
  const waysOfDelivery = createReferenceReader(transport, {
    endpoint: 'wayofdeliveries',
    listKey: 'WayOfDeliveries',
    singleKey: 'WayOfDelivery',
  });
  const voucherSeries = createReferenceReader(transport, {
    endpoint: 'voucherseries',
    listKey: 'VoucherSeriesCollection',
    singleKey: 'VoucherSeries',
  });
  const predefinedVoucherSeries = createReferenceReader(transport, {
    endpoint: 'predefinedvoucherseries',
    listKey: 'PreDefinedVoucherSeriesCollection',
    singleKey: 'PreDefinedVoucherSeries',
  });
  const accountCharts = createReferenceReader(transport, {
    endpoint: 'accountcharts',
    listKey: 'AccountCharts',
  });
  const predefinedAccounts = createReferenceReader(transport, {
    endpoint: 'predefinedaccounts',
    listKey: 'PreDefinedAccounts',
    singleKey: 'PreDefinedAccount',
  });
  const customerReferences = createReferenceReader(transport, {
    endpoint: 'customerreferences',
    listKey: 'CustomerReference',
    singleKey: 'CustomerReference',
  });

  const currencyWrites = createReferenceWriter(transport, writer('currencies', 'Currency'));
  const unitWrites = createReferenceWriter(transport, writer('units', 'Unit'));
  const modeOfPaymentWrites = createReferenceWriter(
    transport,
    writer('modesofpayments', 'ModeOfPayment'),
  );
  const termsOfPaymentWrites = createReferenceWriter(
    transport,
    writer('termsofpayments', 'TermsOfPayment'),
  );
  const wayOfDeliveryWrites = createReferenceWriter(
    transport,
    writer('wayofdeliveries', 'WayOfDelivery'),
  );
  const termsOfDeliveryWrites = createReferenceWriter(
    transport,
    writer('termsofdeliveries', 'TermsOfDelivery'),
  );
  const voucherSeriesWrites = createReferenceWriter(
    transport,
    writer('voucherseries', 'VoucherSeries'),
  );
  const predefinedAccountWrites = createReferenceWriter(
    transport,
    writer('predefinedaccounts', 'PreDefinedAccount'),
  );
  const predefinedVoucherSeriesWrites = createReferenceWriter(
    transport,
    writer('predefinedvoucherseries', 'PreDefinedVoucherSeries'),
  );
  // Customer references take one row in and answer with the whole reference set.
  const customerReferenceWrites = createReferenceWriter(
    transport,
    writer('customerreferences', 'CustomerReference', 'CustomerReferenceRow'),
  );

  return {
    createCurrency: currencyWrites.create,
    updateCurrency: currencyWrites.update,
    deleteCurrency: currencyWrites.remove,
    createUnit: unitWrites.create,
    updateUnit: unitWrites.update,
    deleteUnit: unitWrites.remove,
    createModeOfPayment: modeOfPaymentWrites.create,
    updateModeOfPayment: modeOfPaymentWrites.update,
    deleteModeOfPayment: modeOfPaymentWrites.remove,
    createTermOfPayment: termsOfPaymentWrites.create,
    updateTermOfPayment: termsOfPaymentWrites.update,
    deleteTermOfPayment: termsOfPaymentWrites.remove,
    createWayOfDelivery: wayOfDeliveryWrites.create,
    updateWayOfDelivery: wayOfDeliveryWrites.update,
    deleteWayOfDelivery: wayOfDeliveryWrites.remove,
    createTermOfDelivery: termsOfDeliveryWrites.create,
    updateTermOfDelivery: termsOfDeliveryWrites.update,
    createVoucherSeries: voucherSeriesWrites.create,
    updateVoucherSeries: voucherSeriesWrites.update,
    updatePredefinedAccount: predefinedAccountWrites.update,
    updatePredefinedVoucherSeries: predefinedVoucherSeriesWrites.update,
    createCustomerReference: customerReferenceWrites.create,
    updateCustomerReference: customerReferenceWrites.update,
    deleteCustomerReference: customerReferenceWrites.remove,
    listCurrencies: currencies.list,
    getCurrency: currencies.get,
    listUnits: units.list,
    getUnit: units.get,
    listModesOfPayments: modesOfPayments.list,
    getModeOfPayment: modesOfPayments.get,
    listTermsOfDeliveries: termsOfDeliveries.list,
    getTermOfDelivery: termsOfDeliveries.get,
    listTermsOfPayments: termsOfPayments.list,
    getTermOfPayment: termsOfPayments.get,
    listWaysOfDelivery: waysOfDelivery.list,
    getWayOfDelivery: waysOfDelivery.get,
    listVoucherSeries: voucherSeries.list,
    getVoucherSeries: voucherSeries.get,
    listPredefinedVoucherSeries: predefinedVoucherSeries.list,
    getPredefinedVoucherSeries: predefinedVoucherSeries.get,
    listAccountCharts: accountCharts.list,
    listPredefinedAccounts: predefinedAccounts.list,
    getPredefinedAccount: predefinedAccounts.get,
    listCustomerReferences: customerReferences.list,
    getCustomerReference: customerReferences.get,
  };
}

export const referenceDataOperations = createReferenceDataOperations(defaultFortnoxTransport);
export const {
  listCurrencies,
  getCurrency,
  listUnits,
  getUnit,
  listModesOfPayments,
  getModeOfPayment,
  listTermsOfDeliveries,
  getTermOfDelivery,
  listTermsOfPayments,
  getTermOfPayment,
  listWaysOfDelivery,
  getWayOfDelivery,
  listVoucherSeries,
  getVoucherSeries,
  listPredefinedVoucherSeries,
  getPredefinedVoucherSeries,
  listAccountCharts,
  listPredefinedAccounts,
  getPredefinedAccount,
  listCustomerReferences,
  getCustomerReference,
} = referenceDataOperations;
