"""Evaluate the sibling project's own weights without changing its training workspace."""
import argparse
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import torch

ROOT = Path(__file__).resolve().parents[3] / 'computer-vision' / 'handwriting-ocr'
sys.path.insert(0, str(ROOT / 'src'))
from models import get_model
from torchvision.datasets import EMNIST

RAW = ROOT / '.data_cache/emnist/EMNIST/raw'
CLASSES = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabdefghnqrt'


def data(split):
    prefix = RAW / ('emnist-' + split)
    images = np.memmap(str(prefix) + '-images-idx3-ubyte', np.uint8, 'r', offset=16).reshape(-1, 28, 28)
    labels = np.memmap(str(prefix) + '-labels-idx1-ubyte', np.uint8, 'r', offset=8)
    assert len(images) == len(labels) and labels.max() == 46
    return images, labels


def held_out():
    # Balanced is a subset of ByMerge. Remove matches based on the actual pixels.
    used = {img.tobytes() for split in ('balanced-train','balanced-test') for img in data(split)[0]}
    x, y = data('bymerge-test')
    keep = np.array([img.tobytes() not in used for img in x])
    assert keep.sum() == 97308 == len({img.tobytes() for img in x[keep]})
    return x[keep], y[keep]


@torch.inference_mode()
def score(model, samples):
    images, labels = samples
    predictions = []
    for i in range(0, len(images), 512):
        # EMNIST's raw IDX images store the two spatial axes in reverse order.
        x = torch.tensor(images[i:i+512], dtype=torch.float32).transpose(1, 2).unsqueeze(1) / 255.
        predictions.append(model(x).argmax(dim=1).numpy())
    pred = np.concatenate(predictions)
    cm = np.bincount(labels.astype(int)*47 + pred, minlength=47**2).reshape(47,47)
    n = cm.sum(axis=1)
    hits = cm.diagonal()
    f1 = 2 * hits / (n + cm.sum(axis=0))
    errors = cm.copy()
    np.fill_diagonal(errors, 0)
    common_errors = [
        dict(actual=CLASSES[i], predicted=CLASSES[j], count=int(errors[i,j]))
        for i,j in zip(*np.unravel_index(np.argsort(errors.ravel())[:-6:-1], errors.shape))
    ]
    return dict(samples=len(labels), correct=int(hits.sum()), accuracy=float(hits.sum()/n.sum()),
                macro_f1=float(f1.mean()), classes_detected=int((hits>0).sum()),
                digit_samples=int(n[:10].sum()), letter_samples=int(n[10:].sum()),
                digit_accuracy=float(hits[:10].sum()/n[:10].sum()),
                letter_accuracy=float(hits[10:].sum()/n[10:].sum()), common_errors=common_errors)


@torch.inference_mode()
def annotated_crops(model):
    """Test known character locations independently of the project's page segmenter."""
    import cv2
    from utils import read_detections_from_file, crop_to_bbox
    results = {}
    for ann in sorted((ROOT/'data').glob('*.json')):
        src = next(p for p in ann.parent.glob(ann.stem+'.*') if p.suffix in ('.jpg','.png'))
        gray = cv2.imread(str(src), cv2.IMREAD_GRAYSCALE)
        if np.median(gray) > 127:
            gray = 255 - gray
        patches, labels = [], []
        for item in read_detections_from_file(ann):
            crop = crop_to_bbox(gray, item.bbox)
            _, strokes = cv2.threshold(crop, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)
            x,y,w,h = cv2.boundingRect(strokes)
            scale = 20 / max(w,h)
            patch = cv2.resize(strokes[y:y+h,x:x+w], (max(1,round(w*scale)), max(1,round(h*scale))),
                               interpolation=cv2.INTER_AREA)
            h,w = patch.shape
            top, left = (28-h)//2, (28-w)//2
            padded = np.zeros((28,28), np.float32)
            padded[top:top+h,left:left+w] = patch / 255.
            patches.append(padded)
            labels.append(item.label if item.label in CLASSES else item.label.upper())
        pred = model(torch.from_numpy(np.stack(patches))[:,None]).argmax(dim=1).tolist()
        hits = sum(CLASSES[idx] == label for idx,label in zip(pred,labels))
        results[ann.stem] = dict(samples=len(labels), correct=hits)
    n = sum(item['samples'] for item in results.values())
    correct = sum(item['correct'] for item in results.values())
    return dict(images=results, samples=n, correct=correct, accuracy=correct/n)


@torch.inference_mode()
def pages(checkpoint):
    import cv2
    from evaluate import match_detections_to_ground_truth, categorize_matches
    from ocr import OpticalCharacterRecognition
    from utils import read_detections_from_file
    ocr = OpticalCharacterRecognition.new_from_checkpoint(checkpoint)
    results = {}
    for ann in sorted((ROOT/'data').glob('*.json')):
        src = next(p for p in ann.parent.glob(ann.stem+'.*') if p.suffix in ('.jpg','.png'))
        det = ocr.process_image(cv2.imread(str(src)))
        gt = read_detections_from_file(ann)
        matches = match_detections_to_ground_truth(det, gt, threshold=.75)
        groups = categorize_matches(matches, ignore_case=True)
        results[ann.stem] = dict(labeled=len(gt), predicted=len(det), correct=len(groups.hits),
                                 wrong_label=len(groups.misclasses), missed=len(groups.misses),
                                 extra=len(groups.false_alarms))
    totals = {k:sum(row[k] for row in results.values()) for k in next(iter(results.values()))}
    # Count wrong labels against both precision and recall for end-to-end OCR.
    h, p, n = totals['correct'], totals['predicted'], totals['labeled']
    assert h + totals['wrong_label'] + totals['missed'] == n
    assert h + totals['wrong_label'] + totals['extra'] == p
    return dict(images=results, totals=totals, precision=h/max(1,p), recall=h/n, f1=2*h/(p+n),
                confidence_threshold=ocr.confidence_threshold)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('checkpoint', type=Path)
    parser.add_argument('--crops', action='store_true')
    parser.add_argument('--pages', action='store_true')
    args = parser.parse_args()
    torch.set_num_threads(3)
    for split in ('balanced', 'bymerge'):
        assert ''.join(EMNIST.classes_split_dict[split]) == CLASSES
    digest = hashlib.sha256(args.checkpoint.read_bytes()).hexdigest()
    ckpt = torch.load(args.checkpoint, weights_only=True, map_location='cpu')
    assert ''.join(ckpt['classes']) == CLASSES
    net = get_model(ckpt['model_slug'], num_classes=len(CLASSES))
    net.load_state_dict(ckpt['model_state_dict'])
    net.eval()
    metrics = dict(file=args.checkpoint.name, model=ckpt['model_slug'],
                   sha256=digest,
                   balanced_validation=score(net, data('balanced-test')),
                   bymerge_no_overlap=score(net, held_out()))
    if args.crops:
        metrics['annotated_crops'] = annotated_crops(net)
    if args.pages:
        metrics['pages'] = pages(args.checkpoint)
    assert digest == hashlib.sha256(args.checkpoint.read_bytes()).hexdigest()
    print(json.dumps(metrics, indent=2))
