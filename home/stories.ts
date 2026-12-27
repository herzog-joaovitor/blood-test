/** What each bug does to the shop, for somebody who doesn't write code. */
export const stories: Record<string, string> = {
  'last-item':
    'The shop checks the stock, waits for the bank, and only then takes the shirt. Two people pay for the same one.',
  'two-cores':
    'Two sales run at exactly the same time on two processor cores. Both see one shirt left, and both sell it.',
  'paid-twice':
    "The bank takes the money, but its answer gets lost. The shop tries again without saying that it's the same payment.",
  'failed-refund':
    'The bank refuses a refund. Nobody checks its answer, and the shop records it as paid.',
  'big-discount': 'A R$80.00 voucher on a R$50.00 shirt gives a total of minus R$30.00.',
  'new-status':
    'The shop starts marking disputed payments, but the code that decides what to ship was never told.',
  'missing-product':
    'Somebody orders a product that has left the catalogue, and the shop uses a price that is not there.',
  'past-the-end':
    'Adding up a cart with one item, the shop also reads a second one that does not exist.',
  swapped: 'The shop asks the bank to refund R$0.07 on order 5000, instead of R$50.00 on order 7.',
  'open-session':
    'When the bank refuses a payment, the connection to it stays open. After enough of them, the shop stops.',
  'exact-limit':
    'Shipping is free from R$200.00, but an order of exactly R$200.00 is charged for it.',
  'lost-cent': 'A refund of R$100.00 split between three cards becomes three times R$33.33.',
  'after-paying':
    'An item picked up at the till is added after the customer has paid, so it leaves for free.',
}
