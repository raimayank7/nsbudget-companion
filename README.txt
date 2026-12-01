NSBudget Companion

Use your phone's NSBudget budget on a computer. The budget always stays on your phone.
https://pc.niveshsahayak.in/

This is an early version. Use only made-up entries.
This project holds only the app code. It has no budget entries.
Please do not put real entries, backups, keys, passphrases or connection codes in GitHub issues.

How it is made
budget/ and shared/ are exact copies from NSBudget, so both apps use the same screens and money rules. Never change them here.
Change them in NSBudget, then run:  npm run copy
To only compare the copies, run:    npm run copy -- check
Both project folders (nsbudget-work and nsbudget-companion-work) must be next to each other.

src/memory.ts      the budget's tables are only in this page's memory
src/copy.ts        the temporary copy: the phone's items, with the waiting changes on top
src/jobs.ts        waiting changes, and what happens when the phone refuses one
src/store.ts       the encrypted copy and waiting changes a trusted PC may keep
src/client.ts      the connection to the phone

npm ci --ignore-scripts
npm run check      types
npm test           core tests, including hundreds of random changes on a made-up phone and PC
npm run build      build into dist/
The browser tests for both apps together are in NSBudget: tests/README.txt

The libraries used, with their licences, are listed in licences.txt on the website.

Designed & Developed by: Nivesh Sahayak, https://www.niveshsahayak.in/
