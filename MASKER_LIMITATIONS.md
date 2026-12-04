# Masker limitations

This detector uses regex and heuristics. It will miss some PII and should not be used on real client data as it stands.

The outbound guard re-runs the same detector, so it catches wiring mistakes, not PII the detector cannot recognise.

## Known misses (checked by hand)

| Input | Why it gets through |
|---|---|
| `Chinedu signed the form.` | A single first name with no title or label |
| `Okonkwo Adaeze met us.` | First name not in the built-in list, no title or label |
| `JANE SMITH signed` / `jane smith called` | Names must be capitalised normally |
| `card 4111 1111 1111 1111` | Card numbers are not a detected type |
| `He holds 250,000 dollars` | Amounts must start with `$` |
| `Born 04/12/1980` | Dates of birth are not a detected type |
| `PO Box 123, Austin` | Only numbered street addresses are detected |

## Other limits

- Address and phone patterns mainly follow US formats.
- Look-alike letters (for example Cyrillic letters in place of Latin ones) can hide names and labels.
- Dollar amounts are judged by the words in the same sentence, so some may be masked or missed wrongly.
- Input is plain text only. PDF and DOCX are not parsed.
- Text is Unicode-normalised before masking, so unmasked text can differ from the original in invisible characters and hyphen style.
- The demo has no login. Its API returns the mapping to the browser, and it listens on localhost only.

## Next step

Add a named-entity recognition model such as Microsoft Presidio to catch names the heuristics miss.
