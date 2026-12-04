# Functionality – Logic of Import

**IMPORT** is the Civil Estimate database import on the Estimation screen, immediately to the left of **IMPORT Estimate**. The button is visible to every user. It can be used only by SuperAdmin. For every other role it stays disabled.

## What the button does

1. The user is asked to choose the file `Estimate2223A.mdb` from `C:\Program Files (x86)\Civil Estimate 1`.
2. Any other file is refused with the same instruction. Cancelling the file window stops the import.
3. After the role is confirmed, the screen obtains the database key from the server. The key is not stored in the page and is not shown.
4. The file is read in the browser. The works inside it are listed so the user can choose what to bring in.
5. The chosen file is remembered for the next time this browser opens the import.

Items that are not found in the online software are reported and skipped. A reported line uses this form:

`The Item No {item code} -- {description} is not found in the online Software.`

Imported works are created with blank remarks and today’s creation date. Nothing is written until the user confirms the works to import.
