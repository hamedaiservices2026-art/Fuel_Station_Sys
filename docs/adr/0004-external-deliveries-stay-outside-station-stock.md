# External deliveries are fuel requests with no station and no customer accounts

Okten also books loads that a Carrier delivers to customers outside its own stations (called "bulk" in the meetings). We record these as External deliveries: a Fuel request with a free-text customer name instead of a Station, the same Aramco booking and Carrier job, closing at Delivered with a delivery note. They never touch station stock and only appear in carrier reports and a bulk-litres report. We chose the smallest form that gives the client the litres moved by each carrier, because customer accounts and invoicing are outside the fixed-price scope and the client keeps his accounting system (Hamed, 9 Dec 2026).

## Considered Options

- **Customers as a managed entity with invoicing**: needs pricing, credit and ZATCA e-invoices, all out of scope.
- **Leaving bulk loads out**: the client's carrier totals would then not match what the carriers actually moved.
