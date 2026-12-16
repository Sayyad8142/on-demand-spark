import { describe, expect, it } from 'vitest';
import { mergeDocumentReadings, parsePassbookText } from '../passbookText';
import { textFromTesseract } from '../passbookScan';

describe('multi-section bank documents (invented account fixtures)', () => {
  it('leaves conflicting name spellings blank even when a damaged reading repeats', () => {
    const fields = { holder: 'ASHA RAO', account: '00123456789', ifsc: 'SBIN0004321', bankName: 'State Bank of India', branch: 'TEST ROAD' };
    expect(mergeDocumentReadings([fields, { ...fields, holder: 'ASHA RAD', branch: 'TEST RDAD' }, { ...fields, holder: 'ASHA RAD', branch: 'TEST RDAD' }])).toMatchObject({ holder: '', branch: '', account: fields.account, ifsc: fields.ifsc });
  });
  it('reads SBI columns without treating CIF, MICR or nominee numbers as accounts', () => {
    expect(parsePassbookText('STATE BANK OF INDIA\nName: ASHA RAO    CIF No: 99887766554\nAccount No: 00123456789    Nominee Registration No: 99887766\nIFSC: SBIN0004321    Branch Name: TEST ROAD\nMICR: 500002011')).toMatchObject({ holder: 'ASHA RAO', account: '00123456789', ifsc: 'SBIN0004321', bankName: 'State Bank of India', branch: 'TEST ROAD' });
  });
  it('accepts labelled spaced IFSC characters without replacing letters with digits', () => {
    expect(parsePassbookText('IFSC Code: S B I N 0 0 0 4 3 2 1').ifsc).toBe('SBIN0004321');
    expect(parsePassbookText('IFSC Code: S B I N O 0 0 4 3 2 1').ifsc).toBe('');
  });
  it('reconstructs a split printed label while retaining separate column readings', () => {
    const word = (text: string, x0: number, x1: number) => ({ text, bbox: { x0, x1 } });
    const text = textFromTesseract({ text: '', blocks: [{ paragraphs: [{ lines: [{ text: 'Name: ASHA RAO', bbox: { y0: 0, y1: 20 }, words: [word('Name:', 0, 50), word('ASHA', 150, 210), word('RAO', 215, 260)] }] }] }] });
    expect(parsePassbookText(text).holder).toBe('ASHA RAO');
  });
  it.each(['HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Union Bank of India', 'Canara Bank', 'Bank of Baroda', 'Telangana Grameena Bank'])('recognizes visible %s headings', bank => {
    expect(parsePassbookText(`${bank}\nAccount No: 001234567890`).bankName).toBe(bank);
  });
  it('reads edge-clipped labels without selecting unrelated identifiers', () => {
    expect(parsePassbookText("SBI PASS BOOK\n‘ame: ASHA RAO\nccount No.: 00123456789\nCIF No: 99887766554\nIFSC: SBIN0004321")).toMatchObject({ holder: "ASHA RAO", account: "00123456789", bankName: "State Bank of India", ifsc: "SBIN0004321" });
    expect(parsePassbookText("Nominee ccount No.: 00123456789").account).toBe("");
    expect(parsePassbookText("SBI will never ask for your PIN").bankName).toBe("");
  });
  it('leaves identifiers and damaged documents unfilled', () => {
    expect(parsePassbookText('CIF No: 99887766554\nMICR: 500002011\nNominee Registration No: 00123456789\nMobile: 9988776655').account).toBe('');
    expect(parsePassbookText('Account No: 00123O56789').account).toBe('');
    expect(parsePassbookText('Or Bearer\nNominee Registration No: 00123456789').account).toBe('');
  });
});
