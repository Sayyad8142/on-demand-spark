import {describe,it,expect,vi,beforeEach} from 'vitest';
const mocks=vi.hoisted(()=>({native:vi.fn(()=>true),can:vi.fn(),open:vi.fn()}));
vi.mock('@capacitor/core',()=>({Capacitor:{isNativePlatform:mocks.native}}));
vi.mock('@capacitor/app-launcher',()=>({AppLauncher:{canOpenUrl:mocks.can,openUrl:mocks.open}}));
import {launchBankUpi,canLaunchBankUpi,validBankUpiLink} from '../bankUpiLauncher';
beforeEach(()=>{vi.clearAllMocks();mocks.native.mockReturnValue(true);mocks.can.mockResolvedValue({value:true});mocks.open.mockResolvedValue({completed:true});});
describe('provider-only UPI launching',()=>{
 it.each(['upi://pay?pa=synthetic','phonepe://pay','tez://upi/pay','paytmmp://pay','bhim://pay'])('opens exact returned %s after detection',async url=>{expect(await launchBankUpi(url)).toBe(true);expect(mocks.can).toHaveBeenCalledWith({url});expect(mocks.open).toHaveBeenCalledWith({url});});
 it.each(['https://example.com','javascript:alert(1)','intent://pay','upi://pay\n','garbage'])('refuses %s',async url=>{expect(validBankUpiLink(url)).toBe(false);expect(await launchBankUpi(url)).toBe(false);expect(mocks.open).not.toHaveBeenCalled();});
 it('uninstalled app never launches',async()=>{mocks.can.mockResolvedValue({value:false});expect(await launchBankUpi('phonepe://pay')).toBe(false);expect(mocks.open).not.toHaveBeenCalled();});
 it('desktop never launches native intents',async()=>{mocks.native.mockReturnValue(false);expect(await canLaunchBankUpi('upi://pay')).toBe(false);expect(mocks.can).not.toHaveBeenCalled();});
 it('launch failure cannot claim verification',async()=>{mocks.open.mockRejectedValue(new Error('not installed'));expect(await launchBankUpi('tez://upi/pay')).toBe(false);});
});
