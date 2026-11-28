// AUTO-GENERATED from `telecom-spec.config.yaml` via `pnpm --filter @dn/data-navigator run telecom:spec:sync`.
// Edit `telecom-spec.config.yaml` and re-run the sync script instead of editing this file by hand.

import type { TelecomSpec } from "@/features/telecom/lib/telecom-spec-schema";

export const DEFAULT_TELECOM_SPEC: TelecomSpec = {
  "version": "4.4",
  "specDate": "2026-11-03",
  "dailyReport": {
    "filePattern": "DailyTransactions_AAAAMMJJ.csv",
    "delimiter": "|",
    "columns": [
      "ACCOUNT_ID",
      "ACCOUNT_NAME",
      "ACCOUNT_MSISDN",
      "ACCOUNT_GROUP_ID",
      "ACCOUNT_LAYER_ID",
      "CUSTOMER_MSISDN",
      "CUSTOMER_NAME",
      "CUSTOMER_GROUP_NAME",
      "BRAND_D",
      "BRAND_NAME",
      "BRAND_CATEGORY_ID",
      "BRAND_CATEGORY_NAME",
      "SERVICE_CLASS_ID",
      "SERVICE_CLASS_NAME",
      "TRANSACTION_ID",
      "TRANSACTION_DATE",
      "ORIGINAL_AMOUNT",
      "SOURCE_FEE_1_AMOUNT",
      "SOURCE_FEE_2_AMOUNT",
      "SOURCE_FEE_3_AMOUNT",
      "SOURCE_TAX_AMOUNT",
      "NET_DEBIT_AMOUNT_SOURCE",
      "DEST_COMM1_AMOUNT",
      "DEST_COMM2_AMOUNT",
      "DEST_COMM3_AMOUNT",
      "NET_CREDIT_AMOUNT",
      "REQUEST_ID",
      "EXTERNAL_REFERENCE",
      "REMARK",
      "TRANSACTION_STATUS",
      "REQUESTER_ID",
      "APPROVER_ID",
      "REQUEST_DATE",
      "APPROVE_DATE",
      "CHANNEL",
      "BALANCE_BEFORE",
      "BALANCE_AFTER",
      "REFERENCE_ID",
      "CONFIRMATION_ID",
      "SALES_PERSON",
      "ACCOUNT_NUMBER",
      "GENERATION_TRANSACTION_ID",
      "GENERATION_ACCOUNT_NAME",
      "GENERATION_ACCOUNT_MOBILE_NUMBER",
      "VOUCHER_CODE",
      "SERIAL_NUMBER",
      "EXTRA_INFO1",
      "EXTRA_INFO2",
      "EXTRA_INFO3",
      "EXTRA_INFO4",
      "EXTRA_INFO5"
    ],
    "statuses": {
      "hold": [
        "HLD",
        "TPP",
        "TTO",
        "PRF",
        "RHL",
        "RTO",
        "STO",
        "STP",
        "SRV",
        "SRV1",
        "SRTO",
        "RHD",
        "RHD3",
        "RHD4"
      ],
      "doubt": [
        "DBT",
        "DBA",
        "RDBT",
        "RDBA",
        "SDT",
        "SRDT"
      ],
      "success": [
        "PST",
        "PST1",
        "PST2",
        "PST7",
        "PST8",
        "PST9"
      ],
      "refund": [
        "RFD",
        "RFD3",
        "RFD4"
      ],
      "declined": [
        "DCL",
        "DCT",
        "DCA",
        "DCR",
        "DCB",
        "RDCL",
        "RDCT",
        "RDCA",
        "RDCR",
        "SDL1",
        "SDL2",
        "SDL3",
        "SDL4",
        "SDL7",
        "PDL",
        "PDL1"
      ],
      "submitted": [
        "SBM"
      ]
    }
  },
  "categories": {
    "billPayment": {
      "label": "Bill Payment",
      "channels": [
        {
          "name": "IZIPAY",
          "brandD": [
            39
          ],
          "accountMsisdn": "21619444555",
          "revenue": true
        },
        {
          "name": "SMT",
          "brandD": [
            39
          ],
          "accountMsisdn": "21619777888",
          "revenue": true
        },
        {
          "name": "ENDATAO",
          "brandD": [
            39
          ],
          "accountMsisdn": "21692507919",
          "revenue": true
        },
        {
          "name": "ATB",
          "brandD": [
            35
          ],
          "accountLayerId": 14,
          "accountGroupId": 152,
          "revenue": true
        },
        {
          "name": "KASHY",
          "brandD": [
            39
          ],
          "accountMsisdn": "2160000111222",
          "revenue": true
        }
      ]
    },
    "creditTransfer": {
      "label": "Credit Transfer",
      "services": [
        {
          "name": "Credit Transfer",
          "brandD": [
            88
          ],
          "revenue": true
        },
        {
          "name": "Credit Transfer Bonus",
          "brandD": [
            89
          ],
          "revenue": false
        },
        {
          "name": "CreditTransfer_CashOut",
          "brandD": [
            111
          ],
          "revenue": true
        },
        {
          "name": "Credit_Elec_Personnel_TT",
          "brandD": [
            159
          ],
          "revenue": false
        }
      ]
    },
    "voucherForPayment": {
      "label": "Voucher For Payment",
      "voucherFormat": [
        {
          "codeLength": 16,
          "serialLength": [
            14
          ]
        }
      ],
      "generation": {
        "name": "Voucher For Payment GENERATION",
        "brandD": [
          98
        ]
      },
      "redemption": [
        {
          "name": "Voucher For Payment REDEMPTION",
          "brandD": [
            99
          ],
          "revenue": true
        },
        {
          "name": "REFUND OF VOUCHER REDEEMED",
          "brandD": [
            100
          ]
        }
      ]
    },
    "voucherForRechargeManagement": {
      "label": "Voucher For Recharge Management",
      "overviewLabel": "Voucher For Recharge",
      "evoucherOnDemand": {
        "voucherFormat": [
          {
            "codeLength": 12,
            "serialLength": [
              15
            ]
          }
        ],
        "voix": [
          {
            "name": "MyTT",
            "brandD": [
              119,
              120
            ]
          },
          {
            "name": "PortailTT",
            "brandD": [
              133,
              134
            ]
          },
          {
            "name": "PO9",
            "brandD": [
              150,
              151
            ]
          },
          {
            "name": "AZIZA",
            "brandD": [
              160
            ]
          },
          {
            "name": "RUNPAY",
            "brandD": [
              107,
              115
            ],
            "accountMsisdn": "21693033354"
          },
          {
            "name": "EDC",
            "brandD": [
              107,
              115
            ],
            "accountMsisdn": "21698276912"
          },
          {
            "name": "PAYPOS",
            "brandD": [
              107,
              115
            ],
            "accountMsisdn": "21692836704"
          },
          {
            "name": "USSD 170",
            "brandD": [
              107,
              115
            ],
            "accountLayerId": 6
          }
        ],
        "data": [
          {
            "name": "AZIZA",
            "brandD": [
              157
            ]
          }
        ]
      },
      "tbtConvergent": {
        "voucherFormat": [
          {
            "codeLength": 15,
            "serialLength": [
              13
            ]
          }
        ],
        "generation": {
          "name": "TBT_Carte_Convergante_Batch_Generation",
          "brandD": [
            166
          ]
        },
        "activation": {
          "name": "Activation des cartes de recharge convergente",
          "brandD": [
            163
          ]
        },
        "refund": {
          "name": "Annulation de l'activation des cartes de recharge",
          "brandD": [
            167
          ]
        }
      }
    },
    "recharge": {
      "label": "Recharge",
      "legacyVoucherFormat": [
        {
          "codeLength": 14,
          "serialLength": [
            11
          ]
        },
        {
          "codeLength": 13,
          "serialLength": [
            8,
            9,
            10,
            11,
            12
          ]
        }
      ],
      "voix": {
        "fixed": {
          "ttcash": [
            {
              "name": "Espaces TT",
              "brandD": [
                61
              ],
              "accountLayerId": 12,
              "revenue": true
            },
            {
              "name": "USSD 136",
              "brandD": [
                61
              ],
              "accountLayerId": 9,
              "revenue": true
            },
            {
              "name": "USSD 170",
              "brandD": [
                61
              ],
              "accountLayerId": 6,
              "revenue": false
            },
            {
              "name": "ATB",
              "brandD": [
                9
              ],
              "accountLayerId": 14,
              "accountGroupId": 152,
              "revenue": true
            },
            {
              "name": "SMT",
              "brandD": [
                61
              ],
              "accountMsisdn": "21619111222",
              "revenue": true
            },
            {
              "name": "IZIPAY",
              "brandD": [
                61
              ],
              "accountMsisdn": "21699270724",
              "revenue": true
            },
            {
              "name": "ENDATAO",
              "brandD": [
                61
              ],
              "accountMsisdn": "21692509273",
              "revenue": true
            },
            {
              "name": "RUNPAY",
              "brandD": [
                61,
                147
              ],
              "accountMsisdn": "21693033354",
              "revenue": true
            },
            {
              "name": "EDC",
              "brandD": [
                61
              ],
              "accountMsisdn": "21698276912",
              "revenue": true
            },
            {
              "name": "PAYPOS",
              "brandD": [
                61
              ],
              "accountMsisdn": "21692836704",
              "revenue": true
            },
            {
              "name": "POSTE MOBIDINAR",
              "brandD": [
                61
              ],
              "accountMsisdn": "21692885417",
              "revenue": true
            },
            {
              "name": "MyTT",
              "brandD": [
                118
              ],
              "revenue": true
            },
            {
              "name": "PORTAILTT",
              "brandD": [
                132
              ],
              "revenue": true
            },
            {
              "name": "PO9",
              "brandD": [
                149
              ],
              "revenue": true
            },
            {
              "name": "Eshop",
              "brandD": [
                156
              ],
              "revenue": true
            },
            {
              "name": "Callcenter/XV",
              "brandD": [
                38
              ],
              "accountMsisdn": "21692885461",
              "revenue": false
            },
            {
              "name": "TARAJI MOBILE",
              "brandD": [
                61
              ],
              "accountLayerId": 17,
              "revenue": true
            },
            {
              "name": "TOPNET",
              "brandD": [
                61
              ],
              "accountLayerId": 5,
              "accountGroupId": 696,
              "revenue": true
            }
          ],
          "voucher": [
            {
              "name": "USSD 123",
              "brandD": [
                108
              ],
              "accountMsisdn": "2160123456789",
              "revenue": true
            },
            {
              "name": "MyTT",
              "brandD": [
                122
              ],
              "revenue": true
            },
            {
              "name": "PortailTT",
              "brandD": [
                136
              ],
              "revenue": true
            },
            {
              "name": "CallCenter/XV",
              "brandD": [
                162
              ],
              "revenue": true
            },
            {
              "name": "PO9",
              "brandD": [
                153
              ],
              "revenue": true
            }
          ]
        },
        "mobile": {
          "ttcash": [
            {
              "name": "Espaces TT",
              "brandD": [
                56,
                57,
                58,
                59
              ],
              "accountLayerId": 12,
              "revenue": true
            },
            {
              "name": "USSD 136",
              "brandD": [
                56,
                57,
                58,
                59
              ],
              "accountLayerId": 9,
              "revenue": true
            },
            {
              "name": "USSD 170",
              "brandD": [
                56,
                57,
                58,
                59
              ],
              "accountLayerId": 6,
              "revenue": false
            },
            {
              "name": "ATB",
              "brandD": [
                8,
                31
              ],
              "accountLayerId": 14,
              "accountGroupId": 152,
              "revenue": true
            },
            {
              "name": "SMT",
              "brandD": [
                56,
                57,
                58,
                59
              ],
              "accountMsisdn": "21619111222",
              "revenue": true
            },
            {
              "name": "IZIPAY",
              "brandD": [
                56,
                57,
                58,
                59
              ],
              "accountMsisdn": "21699270724",
              "revenue": true
            },
            {
              "name": "ENDATAO",
              "brandD": [
                56,
                57,
                58,
                59
              ],
              "accountMsisdn": "21692509273",
              "revenue": true
            },
            {
              "name": "RUNPAY",
              "brandD": [
                56,
                57,
                58,
                59,
                146
              ],
              "accountMsisdn": "21693033354",
              "revenue": true
            },
            {
              "name": "EDC",
              "brandD": [
                56,
                57,
                58,
                59
              ],
              "accountMsisdn": "21698276912",
              "revenue": true
            },
            {
              "name": "PAYPOS",
              "brandD": [
                56,
                57,
                58,
                59
              ],
              "accountMsisdn": "21692836704",
              "revenue": true
            },
            {
              "name": "POSTE MOBIDINAR",
              "brandD": [
                56,
                57,
                58,
                59
              ],
              "accountMsisdn": "21692885417",
              "revenue": true
            },
            {
              "name": "MyTT",
              "brandD": [
                117
              ],
              "revenue": true
            },
            {
              "name": "PORTAILTT",
              "brandD": [
                131
              ],
              "revenue": true
            },
            {
              "name": "PO9",
              "brandD": [
                148
              ],
              "revenue": true
            },
            {
              "name": "Eshop",
              "brandD": [
                155
              ],
              "revenue": true
            },
            {
              "name": "Callcenter/XV",
              "brandD": [
                7,
                37
              ],
              "accountMsisdn": "21692885461",
              "revenue": false
            },
            {
              "name": "DTOne",
              "brandD": [
                42,
                43,
                44,
                45,
                46,
                47
              ],
              "revenue": true
            },
            {
              "name": "Bonus DTone",
              "brandD": [
                48,
                51
              ],
              "accountMsisdn": "21692885410",
              "revenue": false
            },
            {
              "name": "Bonus suite recharge DATA",
              "brandD": [
                96
              ],
              "accountMsisdn": "21692885467",
              "revenue": false
            },
            {
              "name": "TARAJI MOBILE",
              "brandD": [
                56,
                57,
                58,
                59
              ],
              "accountLayerId": 17,
              "revenue": true
            },
            {
              "name": "TOPNET",
              "brandD": [
                56,
                57,
                58,
                59
              ],
              "accountLayerId": 5,
              "accountGroupId": 696,
              "revenue": true
            }
          ],
          "voucher": [
            {
              "name": "USSD 123",
              "brandD": [
                109
              ],
              "accountMsisdn": "2160123456789",
              "revenue": true
            },
            {
              "name": "MyTT",
              "brandD": [
                121
              ],
              "revenue": true
            },
            {
              "name": "PortailTT",
              "brandD": [
                135
              ],
              "revenue": true
            },
            {
              "name": "CallCenter/XV",
              "brandD": [
                161
              ],
              "revenue": true
            },
            {
              "name": "PO9",
              "brandD": [
                152
              ],
              "revenue": true
            }
          ]
        }
      },
      "data": {
        "internetSabba": [
          {
            "name": "USSD 236",
            "brandD": [
              95
            ],
            "accountLayerId": 9,
            "revenue": true
          },
          {
            "name": "USSD 170",
            "brandD": [
              95
            ],
            "accountLayerId": 6,
            "revenue": false
          },
          {
            "name": "ESPACES TT",
            "brandD": [
              95
            ],
            "accountLayerId": 12,
            "revenue": true
          },
          {
            "name": "PORTAIL TT",
            "brandD": [
              137
            ],
            "revenue": true
          },
          {
            "name": "MYTT",
            "brandD": [
              123
            ],
            "revenue": true
          },
          {
            "name": "RUNPAY",
            "brandD": [
              95
            ],
            "accountMsisdn": "21693033354",
            "revenue": true
          },
          {
            "name": "PAYSPOS",
            "brandD": [
              95
            ],
            "accountMsisdn": "21692836704",
            "revenue": true
          },
          {
            "name": "EDC",
            "brandD": [
              95
            ],
            "accountMsisdn": "21698276912",
            "revenue": true
          },
          {
            "name": "ENDATAO",
            "brandD": [
              95
            ],
            "accountMsisdn": "21692509273",
            "revenue": true
          },
          {
            "name": "IZIPAY",
            "brandD": [
              95
            ],
            "accountMsisdn": "21699270724",
            "revenue": true
          },
          {
            "name": "TOPNET",
            "brandD": [
              95
            ],
            "accountLayerId": 5,
            "accountGroupId": 696,
            "revenue": true
          },
          {
            "name": "TARAJI MOBILE",
            "brandD": [
              95
            ],
            "accountMsisdn": "21690082810",
            "revenue": true
          }
        ],
        "evoucherData": [
          {
            "name": "USSD 227",
            "brandD": [
              158
            ],
            "revenue": true
          }
        ]
      }
    }
  }
};

/**
 * Authoritative category display labels derived from `telecom-spec.config.yaml`.
 * Changing a category `label` in YAML updates every UI heading, chart, SQL group,
 * export, and Moudir AI prompt automatically.
 */
export const SPEC_CATEGORY_LABELS = {
  billPayment: DEFAULT_TELECOM_SPEC.categories.billPayment.label,
  creditTransfer: DEFAULT_TELECOM_SPEC.categories.creditTransfer.label,
  voucherForPayment: DEFAULT_TELECOM_SPEC.categories.voucherForPayment.label,
  voucherForRechargeManagement: DEFAULT_TELECOM_SPEC.categories.voucherForRechargeManagement.label,
  voucherForRechargeOverview:
    DEFAULT_TELECOM_SPEC.categories.voucherForRechargeManagement.overviewLabel,
  recharge: DEFAULT_TELECOM_SPEC.categories.recharge.label,
} as const;
