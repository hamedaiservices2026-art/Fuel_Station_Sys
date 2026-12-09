# Each carrier has one dispatcher login, and drivers use a one-job link

There are about 20 Carriers with many drivers who change often. In release 1 each Carrier has one Dispatcher account that accepts or rejects Carrier jobs and names the Driver, truck plate and mobile. The Driver gets a link to that one job, shared by the dispatcher (for example on WhatsApp), and records loaded litres, the station QR check, delivered litres and the delivery note photo without signing in. We chose this because Okten cannot create and maintain accounts for every outside driver, and accounts are admin-created with no SMS. Release 2 adds light driver logins created by their dispatcher (Hamed, 9 Dec 2026).

## Consequences

- A job link is a bearer secret for one job: it expires when the job closes and only allows that job's carrier steps.
- The driver is a name, mobile and plate on the Carrier job, not a user, until release 2.
