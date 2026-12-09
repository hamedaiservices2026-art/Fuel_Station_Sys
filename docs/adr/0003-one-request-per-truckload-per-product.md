# A fuel request is one truckload of one product for one station

A station often needs several products at once, and one truck can carry two products in separate compartments. Each Fuel request is still exactly one truckload of one Product for one Station, with its own Aramco booking, Carrier job and Receipt. The station fills one form listing several products and loads, and the system splits it into one Fuel request per product per load. Two requests on the same truck are linked only by carrying the same plate. We chose this because Aramco books, carriers are scored and stations receive per product load, and the delivery variance is measured per load (Hamed, 9 Dec 2026).

## Considered Options

- **One request with several product lines**: matches the station's form, but every later step (booking, carrier accept or reject, not delivered, receipt, variance) would need per-line statuses, which is a request inside a request.
- **One request per truck**: trucks are chosen by the Carrier after the booking, so the truck is not known when the station asks.
