# Adding Italian content

There are three ways, from easiest to most permanent.

## 1. Inside the app (personal vocabulary)

**Ripassa → Aggiungi parole (Add or import).** Everything here is saved on your device, works offline and is included in backups.

- **Importa**: paste an AI reply (extra chat text around the JSON is fine), paste CSV, or choose a `.json` / `.csv` file. You see a preview before anything is added. Duplicates are marked and skipped.
- **Aggiungi**: type one item by hand.
- **Elenco**: search, edit, delete or export your items.

### From an AI conversation

1. Practise Italian with any AI assistant.
2. In the app, tap **Copia il prompt** and send it in that same chat.
3. Copy the reply, paste it into **Importa**, tap **Anteprima**, then add.

DAJÉ! never contacts an AI service itself. You carry the text across, so there is no account, key or cost in the app.

### CSV

First row names the columns. Only `it` and `en` are required.

```csv
it,en,level,cat,ex,exEn,note
la marea,tide,B1,mare,Con l'alta {marea} le onde cambiano.,At high tide the waves change.,
lo scoglio,rock in the sea,B1,mare,,,
```

Commas, semicolons and tabs all work as separators. Without a header row, the columns are read in the order shown above.

## 2. A new pack in the project (built-in content)

1. Create `content/my-pack.json`:

   ```json
   {
     "format": "daje-pack",
     "version": 1,
     "id": "my-pack",
     "items": [
       { "id": "w-la-marea-2", "type": "word", "it": "la marea", "en": "tide", "level": "B1", "cat": "mare" }
     ]
   }
   ```

2. Add `{ "id": "my-pack", "file": "my-pack.json" }` to `packs` in `content/index.json`.
3. Run the check. It names any item with a problem and marks the site as a new version:

   ```bash
   node tools/build.mjs
   ```

4. Upload the changed files, **including `sw.js`**. Without the new `sw.js`, installed copies will not notice the change.

**Never change the `id` of an existing item.** Progress is stored against it.

## 3. Rewards and grammar notes

- `content/rewards.json`: XP per level, bonuses, combos, daily goals, streak rules, how many challenges pass before a missed answer returns (`retryAfter`), ranks and achievements. `modeMultiplier` makes one mode worth more or less.
- `content/topics.json`: the short grammar explanations.

Run `node tools/build.mjs` after editing either.

## Item fields

| Field | Used for | Notes |
|---|---|---|
| `id` | all | Required and unique in project packs. Created for you in the app. |
| `type` | all | `word`, `expression`, `sentence`, `grammar`, `verb`, `prompt` (project packs only; for PARLA) |
| `it`, `en` | all | Required. Give nouns their article. |
| `level` | all | `A1` `A2` `B1` `B2` `C1` `C2` |
| `cat` | all | A category id from `content/index.json`. Personal items may invent one. |
| `accept` | typed and built answers | Other correct Italian answers |
| `ex`, `exEn` | words, expressions | Example; put `{braces}` round the target word |
| `distractors` | `grammar`, `verb` | Exactly 3, and clearly wrong in that sentence |
| `answers` | `grammar`, `verb` | Other correct words for the gap |
| `verb`, `tense` | `verb` | For example `"andare"`, `"imperfetto"` |
| `topic` | grammar help | A key from `content/topics.json` |
| `tiles` | `sentence` | Extra wrong tiles for COSTRUISCI. They must not make a second correct sentence. |
| `syn` | advanced matching | A short Italian definition or synonym |
| `samples` | `prompt` | More model answers |
| `note` | feedback | One short explanation in English |
| `region`, `register` | labels | For example `"Roma"`, `"informale"` |

### Writing accepted answers

- `[a|b]` means either: `sono [stanco|stanca]`
- `(word )` is optional: `(io )vado a casa`

Capital letters and punctuation are ignored. Small typing slips are forgiven unless they make a different real word.

### Before you publish new items

- Would a native speaker say it today?
- Is every wrong option really wrong *in this sentence*?
- Have you listed the other correct answers?

`node --test` checks for some of these mistakes, such as an extra tile that creates a second right answer. It cannot judge whether the Italian is natural.
