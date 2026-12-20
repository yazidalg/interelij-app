# intereliJ: market, go-to-market and pilot plan

Status: draft for the Full Orbit upgrade. Testnet only. Nothing here is a result, a signed partner or a legal opinion. Every claim that needs a source or a signature is a `TODO(owner)` for the repo owner to fill.

## 1. Who uses it first

**Donors.** Indonesian diaspora members working abroad, starting with Malaysia, Saudi Arabia, Hong Kong and Taiwan, who give to the house of worship in their home town: a mosque, church, pura, vihara or klenteng.

**Stewards.** The three people who run one house of worship's renovation fund (for example the chair, the treasurer and one elder or committee member). One steward account serves one house of worship.

The first pilot is deliberately small: one house of worship, its three stewards, and the WhatsApp groups where its diaspora donors already talk.

## 2. The problem, in their words

These are the concerns as we understand them from the project's framing. They are not quotes from interviews.

- "I want to help build the mosque (church, pura, vihara, klenteng) in my home town, but I am far away."
- "I trust our treasurer, but I cannot see what happens to the money after I send it."
- "If something goes wrong, I find out months later, and there is nothing I can do."
- "If I speak up, I may offend people in my own community." (This is why objections are anonymous.)

TODO(owner): replace this list with real quotes from conversations with donors and stewards, with consent, once the pilot starts.

## 3. Why existing tools do not solve enforcement

| Option | What it does | What it cannot do |
|---|---|---|
| Bookkeeping apps and spreadsheets | Record and report spending | They report after the fact. They cannot stop a payment. |
| Bank transfer to a treasurer | Moves money quickly | Custody sits with one person. Donors have no view and no veto. |
| Crowdfunding platforms | Collect from many donors | The platform holds the money itself, and release rules are the platform's, not the community's. |

## 4. What intereliJ enforces on chain

| Rule | How |
|---|---|
| Money is held, not sent to a person | Trustless Work escrow on Stellar, released per stage |
| No single person can release | 2 of 3 stewards must approve. New programs: the approver is a Soroban custom account that checks the signatures; older programs: a Stellar multisig account. One signature is rejected by the network |
| Donors can stop a bad stage | Any donor can object anonymously with a zero-knowledge proof. If a third of donors object, the stewards' account on Stellar refuses the approval, even if every steward signs |
| Everything can be checked | Escrow balance, stages, invoices, objections and payouts are visible on Stellar Expert |
| Rupiah only at the edge | Funds are USDC on chain. Rupiah payout happens through a payout partner (currently a labelled mock on testnet) |

What it does not do: it does not prove a mosque roof was really built (stewards post receipts and photos for people to judge), and it does not hide where money goes. Funds are transparent. Only which donor objected is hidden.

## 5. Market size

Only figures with a citable official source belong here. None has been verified yet.

| Figure | Value | Source |
|---|---|---|
| Indonesian migrant workers abroad | TODO(owner): verify figure and source (e.g. BP2MI) | TODO(owner): URL |
| Remittances to Indonesia, annual | TODO(owner): verify figure and source (e.g. World Bank / KNOMAD, or Bank Indonesia) | TODO(owner): URL |
| Indonesian workers in Malaysia, Saudi Arabia, Hong Kong, Taiwan | TODO(owner): verify figure and source | TODO(owner): URL |
| Number of houses of worship in Indonesia | TODO(owner): verify figure and source (e.g. Ministry of Religious Affairs) | TODO(owner): URL |

Do not add a "total addressable market" number unless every input above has a source.

## 6. Go-to-market

1. **Start with one house of worship**, not a platform launch. A real renovation with three willing stewards beats broad awareness.
2. **Reach donors where they are**: the house's diaspora WhatsApp groups, shared by the stewards themselves. Trust comes from the stewards, not from us.
3. **Make the first gift easy**: passkey wallet, no seed phrase, fees sponsored, top-up in local currency (mock on testnet today).
4. **Make checking easy**: every program page links to Stellar Expert, and donors can look up their receipt.
5. **Expand by example**: other houses in the same town or faith see a funded, reported renovation and ask to join. Other corridors (see SPEC) come later.

## 7. Pilot plan

All items are targets to be measured, not results.

| Step | What happens | Target to measure |
|---|---|---|
| 1. Agree | Letter of intent signed with one house of worship (section 8) | Letter signed and scanned into `docs/loi/` |
| 2. Set up | Three stewards onboarded, one program with two stages created on testnet | All three stewards sign in and sign a test approval |
| 3. Invite | Stewards share the program in the diaspora WhatsApp groups | Number of donors who complete a test donation |
| 4. Run a stage | Steward requests a stage with an invoice, objection window opens, 2 of 3 approve | Time from request to release; whether any objection was raised |
| 5. Report | Steward posts receipts and photos | Report posted before the next stage is requested |
| 6. Review | Short interviews with stewards and donors | Would donors give again; would stewards keep using it |

Success criteria (the owner sets them before the pilot, then compares them with what is measured):

- TODO(owner): minimum number of donors in the pilot.
- TODO(owner): minimum share of stewards who complete approval without help.
- TODO(owner): maximum acceptable time from stage request to release.
- TODO(owner): what counts as a "yes, continue" from the house of worship.

A pilot with real money is out of scope until the questions in section 9 are answered.

## 8. Letter of intent (placeholders)

- Who signed: TODO(owner): names and roles
- Which house of worship: TODO(owner): name, town, faith
- Date signed: TODO(owner): YYYY-MM-DD
- Scanned letter: TODO(owner): link to `docs/loi/YYYY-MM-DD-house-name.pdf`

Use [`loi/TEMPLATE.md`](loi/TEMPLATE.md). Do not claim a partner anywhere until this section holds a real signed letter.

## 9. Regulatory notes (Indonesia)

This section is a structure only. It contains no legal claims. A lawyer must review it before any real-money use.

### 9.1 Public fundraising rules (pengumpulan uang atau barang)

- Topic: Indonesian rules on collecting money or goods from the public, and whether a community renovation fund for a house of worship counts and needs a permit.
- Regulation reference: TODO(owner): cite the regulation and article.
- Who the rule applies to (the stewards, intereliJ, or both): TODO(owner).

### 9.2 Crypto is not legal tender in Indonesia

- Position to verify: payment inside Indonesia must be made in rupiah.
- Citation: TODO(owner): cite the regulation.

### 9.3 OJK oversight of crypto assets

- Position to verify: which authority supervises crypto assets in Indonesia today.
- Citation: TODO(owner): cite the OJK regulation.

### 9.4 How intereliJ is positioned

- On chain, only USDC, on Stellar testnet for now.
- Rupiah only through a licensed payout partner. Today the payout is a labelled mock. TODO(owner): name the partner and its licence once real.
- Zakat is out of scope. intereliJ is for project funds, not zakat collection or distribution.
- Release is decided by the escrow rules and the stewards' signatures, not by intereliJ. TODO(owner): confirm with a lawyer whether this framing holds.

### 9.5 Open questions for a lawyer

1. Does a stewards-run renovation fund collected from diaspora donors need a fundraising permit, and from whom?
2. Does accepting USDC from donors abroad create any obligation for the stewards or for intereliJ?
3. What licence must the payout partner hold, and what must we show them?
4. Is converting USDC to rupiah for a house of worship treated differently from a personal remittance?
5. Do the donor privacy features (anonymous objection, receipt codes) conflict with any record-keeping duty?
6. What tax treatment applies to the house of worship and to donors?
7. Is any disclosure needed for donors in Malaysia, Saudi Arabia, Hong Kong or Taiwan?

TODO(owner): get written answers from a lawyer and link them here.
