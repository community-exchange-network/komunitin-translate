# Translation screen coverage

Komunitin revision [aac59817c9](https://github.com/community-exchange-network/komunitin/tree/aac59817c9b0b13c816a0864660cf1953a51a60e). The scan covers 57 route screens across Komunitin and CES. Redirects and superadmin tools are excluded.

| File | Entries | Observed | Linked only | No screen |
| --- | ---: | ---: | ---: | ---: |
| Index | 466 | 298 | 127 | 41 |
| Admin | 118 | 100 | 17 | 1 |
| Contributions | 52 | 46 | 4 | 2 |
| CES Index | 95 | 73 | 21 | 1 |
| CES Admin | 65 | 58 | 7 | 0 |
| All | 796 | 575 | 176 | 45 |

An observed entry appeared in at least one sampled state of its flavor. A linked entry has a route, menu or notification context from the source analysis. The data does not establish that every runtime state has been exercised. The editor lists the individual screens and code references.

## Entries without a linked screen

Check for dynamic key construction, inactive components and retired features before removing any string. Baseline and CES entries count separately even when they use the same key.

| Translation key | Evidence |
| --- | --- |
| `index.member` | No static reference found |
| `index.komunitinIs` | No static reference found |
| `index.newInKomunitin` | No static reference found |
| `index.findGroupNearby` | No static reference found |
| `index.useLocation` | No static reference found |
| `index.orSelectCountry` | No static reference found |
| `index.findComunnity` | No static reference found |
| `index.loginWithGoogle` | No static reference found |
| `index.loginWithFacebook` | No static reference found |
| `index.loginWithMail` | No static reference found |
| `index.exchanges` | No static reference found |
| `index.circulation` | No static reference found |
| `index.andMoreCategories` | No static reference found |
| `index.statement` | No static reference found |
| `index.nNeeds` | No static reference found |
| `index.nOffers` | No static reference found |
| `index.personalAccount` | No static reference found |
| `index.businessAccount` | No static reference found |
| `index.publicAccount` | No static reference found |
| `index.organizationAccount` | No static reference found |
| `index.komunitinProject` | No static reference found |
| `index.enableLocationText` | [components/LocationBanner.vue line 7](https://github.com/community-exchange-network/komunitin/blob/aac59817c9b0b13c816a0864660cf1953a51a60e/app/src/components/LocationBanner.vue#L7) |
| `index.deniedLocationText` | [components/LocationBanner.vue line 7](https://github.com/community-exchange-network/komunitin/blob/aac59817c9b0b13c816a0864660cf1953a51a60e/app/src/components/LocationBanner.vue#L7) |
| `index.enableLocation` | [components/LocationBanner.vue line 19](https://github.com/community-exchange-network/komunitin/blob/aac59817c9b0b13c816a0864660cf1953a51a60e/app/src/components/LocationBanner.vue#L19) |
| `index.charge` | No static reference found |
| `index.addContact` | No static reference found |
| `index.type` | No static reference found |
| `index.username` | No static reference found |
| `index.test` | No static reference found |
| `index.oldPassword` | No static reference found |
| `index.oldPasswordHint` | No static reference found |
| `index.emailChanged` | No static reference found |
| `index.daily` | No static reference found |
| `index.quarterly` | No static reference found |
| `index.accountCode` | No static reference found |
| `index.accountCodeHint` | No static reference found |
| `index.setAccount` | No static reference found |
| `index.accountCodeRequired` | No static reference found |
| `index.payerGroup` | No static reference found |
| `index.payeeGroup` | No static reference found |
| `index.volume` | No static reference found |
| `admin.loadingIcons` | No static reference found |
| `topup.topupReceiveAmount` | No static reference found |
| `topup.topupStatus` | No static reference found |
| `ces.member` | No static reference found |

Regenerate with `npm run coverage` after refreshing the catalogs and the two screen scans.
