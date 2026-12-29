# Handwriting recognition evaluation

The residual CNN correctly read **85,828 of 97,308 isolated handwritten characters (88.20%)**. On this sample the model recognized 91.04% of digits and 84.74% of letters. The most common error was reading the letter O as zero, accounting for 2,199 of the 11,480 mistakes.

## Character classification

All three models saw the same test images and used the same 47 classes. Accuracy counts the fraction of images classified correctly. Macro F1 averages the F1 scores of the 47 classes equally, giving uncommon letters the same weight as frequent digits.

| Model | Correct | Accuracy | Macro F1 | Digits | Letters |
| --- | ---: | ---: | ---: | ---: | ---: |
| Logistic regression | 65,202 | 67.01% | 0.537 | 73.08% | 59.59% |
| Multilayer perceptron | 83,181 | 85.48% | 0.779 | 87.96% | 82.46% |
| Residual CNN | 85,828 | 88.20% | 0.823 | 91.04% | 84.74% |

The trainer selected checkpoints using the 18,800 images in EMNIST Balanced's test split. The CNN scored 90.20% on those images, which makes that figure a validation score.

For a separate test, I compared the raw 28 × 28 pixels of every EMNIST ByMerge test image with the 112,800 Balanced training images and the 18,800 validation images. Removing 19,015 exact matches from 116,323 images left 53,477 digits and 43,831 letters. All remaining images were distinct and the two datasets used the same label order. I corrected the stored image orientation, scaled intensities to [0, 1] and took the highest scoring class for every sample.

This test covers individual characters. It does not establish performance on unseen writers, cursive words or complete documents. EMNIST merges some letter cases. The duplicate check cannot rule out similar handwriting from the same writer.

## Full images

The end-to-end test runs the project's own segmenter and the saved CNN on six project examples. The evaluator reads the annotations separately after inference. A correct prediction must match a location and a label. A wrong label counts against both precision and recall. The project's matching procedure pairs boxes once, in order of increasing center distance, up to 0.75 times the mean of their diagonals. Lowercase letters absent from the 47 classes map to their uppercase equivalents. The results describe these examples and may reflect tuning on them.

At the default confidence threshold of 0.20 the pipeline **located and correctly labeled 235 of 261 characters**. It returned 261 predictions, including 25 wrong labels and one unmatched prediction. It missed one annotated character. Pooled precision and recall were both 90.04%, giving an F1 score of 0.900. This scoring rule counts misclassifications in the precision denominator, which the project's own evaluation script excludes.

| Example | Annotated | Located and correctly labeled |
| --- | ---: | ---: |
| Alphabet | 36 | 35 |
| Chalkboard | 90 | 85 |
| Crazy frederick | 47 | 37 |
| Five boxing wizards | 31 | 29 |
| Pi | 16 | 12 |
| Quick brown fox | 41 | 37 |

## Diagnostic using supplied character boxes

For comparison, the same CNN read **197 of 261 characters (75.48%)** when I used the annotated bounding boxes and a simple crop instead of the full preprocessing pipeline. For each crop I applied Otsu thresholding after orienting the image so the background was dark, trimmed the blank borders, scaled the longer dimension to 20 pixels and centered the result on a 28 × 28 canvas. Multiple preprocessing steps change between these tests, so the difference cannot be attributed to any single step.

## Reproducing the measurements

The tested OCR checkout was `ccacd85`, with the CNN from `8d127e3` and segmentation from `89702d8`. The [evaluation script](evaluate_ocr.py) reads the sibling project's cached EMNIST files, annotations and saved checkpoints. [Results](ocr-results.json) include the checkpoint hashes, individual image counts and most common classification errors. From the website repository root run the following commands.

```sh
ocr=../computer-vision/handwriting-ocr
for name in logreg_best mlp_best
do
  "$ocr/venv/bin/python" -B resumes/targeted/evaluate_ocr.py "$ocr/models/$name.pt"
done
"$ocr/venv/bin/python" -B resumes/targeted/evaluate_ocr.py "$ocr/models/checkpoint_best.pt" --crops --pages
```
