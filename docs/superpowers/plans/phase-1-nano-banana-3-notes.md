# Nano Banana 3 live check (Phase 1, Task 6)

Run 2026-12-09 on the dev deployment, driven from the CLI (`npx convex run visualization/generate:generate`), no browser. Input: `apps/web/public/viz/bungalow-detail.jpg` converted to a 512x512 PNG (kept small so the base64 fits on a command line). Prompt for every run: `Modern townhomes with front porches`, `sourceType: "upload"`.

## The 400 and the fix

First run used the old request body unchanged. Nano Banana 3 (`gemini-nano-banana-3`) answered HTTP 400:

    max_output_tokens is not supported for this model.   (status INVALID_ARGUMENT)

The shared caller then fell back to `gemini-3-pro-image-preview`, which returned an image. The run looked like a success: `modelUsed` was the fallback and the only sign was the log line
`[gemini] ok via gemini-3-pro-image-preview after gemini-nano-banana-3#1:unknown(400) gemini-3-pro-image-preview#1:ok(200)`.
The 400 text came from a throwaway probe action (deleted, not committed) that sent a text-only request with the same config and printed the error body.

Fix: removed `maxOutputTokens: 8192` from `generationConfig`. Nothing else changed.

## Request body that worked (POST `/v1beta/models/gemini-nano-banana-3:generateContent`)

    {
      "contents": [{ "parts": [
        { "inlineData": { "mimeType": "image/png", "data": "<source>" } },
        { "inlineData": { "mimeType": "image/png", "data": "<mask, only when masking>" } },
        { "text": "I have provided a reference image of a site. <enhanced prompt>" }
      ] }],
      "generationConfig": {
        "temperature": 0.7,
        "topP": 0.9,
        "responseModalities": ["TEXT", "IMAGE"]
      }
    }

With a mask the text starts `I have provided a source image and a mask image (white areas indicate regions to modify). `. No `thinkingConfig` is sent (the caller strips it for image models). No `imageConfig`. `temperature` and `topP` were accepted.

## Response shape

One candidate, one part: `inlineData` with mimeType `image/jpeg` (not PNG). No text part (`responseText` empty) in all three successful runs.

## Results

| Run | modelUsed | Seconds (wall / generationTimeMs) | Returned size | `[gemini]` log line |
|---|---|---|---|---|
| 1, old body (with maxOutputTokens) | gemini-3-pro-image-preview (fallback) | 14 / 12552 | 1024x1024 jpeg | yes, the 400 line above |
| 1 again, body fixed, no mask | gemini-nano-banana-3 | 13 / 10967 | 512x512 jpeg | none (first try) |
| 2, mask (white 300x220 rectangle on black, 512x512 PNG) | gemini-nano-banana-3 | 9 / 7388 | 512x512 jpeg | none (first try) |

Returned size matched the input size on Nano Banana 3 (512 in, 512 out). The fallback model returned 1024x1024 for the same 512 input.

Mask run: the call succeeded with a valid image. I did not open either generated image, so I cannot say whether the masked area changed. The mask format was copied from the client (black background, white = area to modify, same pixel size as the source, PNG).

## Analysis (Task 6 step 8)

`visualization/analyze:analyzeSite` on the same image: `modelUsed` `gemini-4-neon`, 24.7 s inside the action, first try, no `[gemini]` line, all result fields present. Because `analyzeSite` needs a storage id and the upload mutation requires login, a throwaway action stored the image (deleted, not committed).

## Spend

3 image generations (run 1 old body, run 1 fixed, run 2 mask) and 1 analysis. Cap was 3 and 2.

## Still unknown

- Whether Nano Banana 3 has a size parameter. The Context7 copy of Google's docs lists `gemini-nano-banana-2.1` with `imageConfig: { aspectRatio, imageSize }` (1K/2K/4K) but does not mention `gemini-nano-banana-3` at all. Not tried here.
- Output size for a larger input (only 512x512 tested).
- Multi-image output (only one image part ever returned) and multi-turn editing.
- Whether the masked area actually changed (images not viewed).
- Whether `maxOutputTokens` is rejected only by this model; the fallback accepted it.
- Why the first fallback image was 1024x1024.
