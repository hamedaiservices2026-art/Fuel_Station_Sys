# Stock is the sum of stock movements, and closing a shift re-bases it on the dip

A Tank's stock is never stored as a number anyone edits. Every change is an appended stock movement (receipt, sale, variance adjustment, correction), and stock is their sum. We chose this because release 2 phones work offline: appended rows from two phones never conflict, while two offline edits of one balance would overwrite each other. Closing a shift appends the shift's sales and an adjustment equal to the stock variance, so after every close the ledger equals the measured dip, which is also the next shift's opening.

## Considered Options

- **A balance column per tank, updated in place**: simpler to read, but loses history and breaks under offline sync.
- **Ledger without variance adjustments**: the book balance would drift away from the dip forever, while the shift close already treats the dip as the truth for the next opening.

## Consequences

- A closed shift is never edited; a Correction is a new movement linked to the original (see ADR 0006).
