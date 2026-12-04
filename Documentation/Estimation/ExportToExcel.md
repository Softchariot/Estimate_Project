# Functionality – Logic of Export To Excel

**Export To Excel** is on the Estimation screen, inside the **Reports** menu. The menu stays unavailable until a work is selected. The export always covers **every sub-work** of that work. It does not ask for a single sub-work.

Choosing an option downloads one Excel workbook. The estimate on screen is not changed. Quantities, amounts, and amounts in words are Excel formulas, so editing a measurement in the file recalculates the abstract and the recapitulation.

## 1. The two options

After **Export To Excel** is clicked, two choices are shown.

1. **Export Without Measurements.** The Measurements sheet keeps three blank yellow rows for each measured item.
2. **Export With Measurements.** Those blank rows are replaced by the saved rows from **WorkMeasurement** for that item.

Both options use the same RecapSheet, Abstract sheet, filename, and item numbering. Only the yellow measurement rows differ.

## 2. File name

The downloaded name is:

`Estimate No-<WorkId>-<OrgCode>-<date-time>.xlsx`

| Part | Source |
| --- | --- |
| WorkId | Selected work (`MasterWork.MasterWorkId`) |
| OrgCode | Organisation of the user who owns the work |
| Date-time | India time, `dd-Mon-yy-hh-mm-ss` |

Characters that are not allowed in a file name are removed from the organisation code.

## 3. Where the figures come from

The workbook is built from the same abstract model as the Abstract Report, for all sub-works.

- **Quantity** starts as the sum of `WorkMeasurement.Quantity` for that abstract item.
- **Rate** is `WorkAbstract.FinalRate`.
- **Amount** is the Excel formula Quantity × Rate.
- When the Measurements sheet has a Say quantity, the Abstract quantity is replaced by a link to that Say cell.

## 4. RecapSheet

1. The title is **Recapitulation Sheet**, centred and underlined across columns A to C.
2. The name of work is a link to the Abstract sheet.
3. Each sub-work is one row: serial, name, amount, and a blank remarks cell.
4. The name and amount are links to the matching sub-work heading and **Total For Sub Work** on the Abstract sheet.
5. **Total** is in column B, right aligned. Its amount sums the sub-work amounts and includes one blank row under the last sub-work.
6. **Total in Words** is bold in column B. The next row merges B and C and shows the amount in words in italics. The words stay linked to the total.

## 5. Abstract

Columns are **Item No**, **SSR Item No**, **Description**, **Quantity**, **Rate**, **Unit**, **Amount**, and **Remarks**.

- The title **Abstract** is centred across the first seven columns. Remarks is outside that title.
- **Name of Work** is bold on the next row.
- Each sub-work heading puts the label in columns A and B and the sub-work name in column C.
- Description text is justified.
- A parent heading is bold and has no quantity, rate, or amount.
- A measured line stores quantity to three decimals and rate as rupees. Amount is `=D*E`.
- Rate-calculation text is a separate description row under the item, not inside the item description.
- **Total For Sub Work** sums the amount column and includes one blank row before the total.
- The row under the total converts that total into words.

### Item numbers

Item numbers **continue** from one sub-work to the next. They do not restart at 1.

- The serial number is placed on the main parent heading.
- When that parent has more than one billed item, the items are numbered **1A**, **1B**, **1C**, and so on.
- A parent with only one billed item leaves the child’s item number blank.
- An item with no parent heading carries the serial on itself.

## 6. Measurements

Columns are:

| Column | Heading | Contents |
| --- | --- | --- |
| A | Item No | Link to the Abstract item number |
| B | SSR Item No | Link to the Abstract SSR item number |
| C | Description | Item description, or the measurement description on a yellow row |
| D | Nos. | Number |
| E | L. | Length |
| F | B. | Breadth |
| G | D. | Height |
| H | Quantity | `PRODUCT` of columns D to G |

The sheet title and the name of work link back to the Abstract sheet. Sub-work headings and item descriptions are links as well. Parent headings are listed, but they do not get measurement rows.

### Export Without Measurements

Each measured item is followed by **three blank yellow rows**. Column H of each row is `PRODUCT(D:G)`. The user can type Nos., Length, Breadth, and Depth into those rows.

### Export With Measurements

The three blank rows are not created. One yellow row is written for each saved `WorkMeasurement` of that abstract item, in sequence order.

- **C** is `Description`.
- **D** is `Number`.
- **E** is `Length`.
- **F** is `Breadth`.
- **G** is `Height`.
- **H** remains `PRODUCT(D:G)`.

An item with no saved measurements has no yellow rows. Its item total is 0.

### Total, Say, and the Abstract quantity

Under the yellow rows:

1. **Total for this Item** sums column H. The total cell is light blue.
2. **Say** is `MROUND` of that total to the nearest 0.5. The Say cell is blue.
3. **Unit** links to the Abstract unit.
4. One orange blank row separates the item from the next item.
5. The Abstract quantity for that item is set to the Say cell and filled with the same blue.

The Say figure does not read the Abstract quantity, so there is no circular reference. Abstract amounts and the recapitulation follow the Say quantity.

## 7. Spell sheet

A hidden sheet named **Spell** holds the number-to-words lookup. Recap and Abstract wordings use it. The wording updates when the linked total changes. Amounts are rounded to whole rupees before they are written in words.

## 8. What the export does not do

- It does not insert, update, or delete estimate rows.
- It does not change measurements, abstracts, rates, or reports stored in the application.
- It does not open a sub-work picker.
- Closing the file, or choosing either export option, leaves the selected work and the data on screen as they were.
