import { practiceText } from "@/i18n/practice";
import { displayText, useWorkerLanguage, serviceLabel, bookingStatusLabel, displayLocale } from "@/i18n/display";
import { useState, useEffect, useRef, useMemo } from "react";
import { useWorkerRatings } from "@/hooks/useWorkerRatings";
import { useWorkerPayouts } from "@/hooks/useWorkerPayouts";
import { computePayoutTotals } from "@/lib/payoutDisplay";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useWorkerProfile } from "@/hooks/useWorkerProfile";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, User, Loader2, Trash2, LogOut, ChevronDown, X, Pencil, Languages, Star, Briefcase, Wallet, Settings, MessageSquare, BarChart3, Camera, Upload, Clock, ChevronRight, Shield, FileText, HelpCircle, Phone, QrCode, CreditCard, FlaskConical } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import RatingBreakdown from "@/components/RatingBreakdown";
import { DEMO_WORKER } from "@/config/demoData";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import BottomNav from "@/components/BottomNav";
import UpiQrUpload from "@/components/UpiQrUpload";
import { getInstalledVersionSync, loadInstalledVersion, versionLabel } from "@/lib/installedVersion";

import PriorityScoreCard from "@/components/profile/PriorityScoreCard";
import ServicePricingEntry from '@/components/profile/ServicePricingEntry';
import { readCollectWorkerUpi, isValidUpi } from '@/lib/bankOnboarding';
import { useBankDetails } from '@/hooks/useBankDetails';
import { bankSetupFor } from '@/lib/bankSelfService';
import { AddBankDetailsCard } from '@/components/bank/AddBankDetailsCard';
import { BankStatusBadge } from '@/components/bank/BankStatusBadge';

const SERVICES = [{
  value: "maid",
  label: "Maid Service",
  icon: "🧹"
}, {
  value: "bathroom_cleaning",
  label: "Bathroom Cleaning",
  icon: "🧼"
}];
const SERVICE_VALUES = new Set(SERVICES.map(service => service.value));
interface Community {
  id: string;
  name: string;
  value: string;
  is_active: boolean;
}
export default function Profile() {
  useWorkerLanguage();
  const [installedVersion, setInstalledVersion] = useState(getInstalledVersionSync);
  useEffect(() => {
    let active = true;
    void loadInstalledVersion().then(version => { if (active) setInstalledVersion(version); });
    return () => { active = false; };
  }, []);
  const navigate = useNavigate();
  const {
    toast
  } = useToast();
  const {
    user
  } = useAuth();
  const isGuestMode = localStorage.getItem('guest_mode') === 'true';
  const {
    worker: realWorker,
    loading: realWorkerLoading,
    updateWorker,
    refetch: refetchWorker
  } = useWorkerProfile(!isGuestMode ? user?.id : undefined);
  const worker = isGuestMode ? DEMO_WORKER : realWorker;
  const workerLoading = isGuestMode ? false : realWorkerLoading;
  const {
    t,
    i18n
  } = useTranslation();
  const [fullName, setFullName] = useState("");
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [selectedCommunities, setSelectedCommunities] = useState<string[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [updating, setUpdating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const { bank: bankDetails, refetch: refetchBank } = useBankDetails(isGuestMode ? null : user?.id);
  const bankSetup = bankSetupFor(bankDetails);
  useEffect(() => { if (editDialogOpen && user?.id && !isGuestMode) void refetchBank(); }, [editDialogOpen, user?.id, isGuestMode, refetchBank]);
  const [phone, setPhone] = useState("");
  const [upiId, setUpiId] = useState("");
  const [collectUpi, setCollectUpi] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void readCollectWorkerUpi().then(value => { if (!cancelled) setCollectUpi(value); });
    return () => { cancelled = true; };
  }, [user?.id, editDialogOpen]);
  const [upiQrUrl, setUpiQrUrl] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const payoutReady = !!(worker as any)?.payout_ready;
  
  // Hidden debug screen trigger - tap version 5 times
  const versionTapCount = useRef(0);
  const versionTapTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  const handleVersionTap = () => {
    versionTapCount.current++;
    
    if (versionTapTimeout.current) {
      clearTimeout(versionTapTimeout.current);
    }
    
    if (versionTapCount.current >= 5) {
      versionTapCount.current = 0;
      navigate('/auth-debug');
      return;
    }
    
    // Reset count after 2 seconds of no taps
    versionTapTimeout.current = setTimeout(() => {
      versionTapCount.current = 0;
    }, 2000);
  };

  // Earnings data — same server records and rules as the Earnings screen.
  const payoutWorkerId = isGuestMode ? null : (realWorker?.id ?? user?.id ?? null);
  const { payouts: workerPayouts } = useWorkerPayouts(payoutWorkerId);
  const payoutTotals = useMemo(() => computePayoutTotals(workerPayouts), [workerPayouts]);
  const [guestEarnings, setGuestEarnings] = useState({ total: 0, today: 0, month: 0 });
  const totalEarnings = isGuestMode ? guestEarnings.total : payoutTotals.total;
  const todayEarnings = isGuestMode ? guestEarnings.today : payoutTotals.today;
  const monthEarnings = isGuestMode ? guestEarnings.month : payoutTotals.month;
  const [completedJobs, setCompletedJobs] = useState(0);
  const { summary: ratingSummary } = useWorkerRatings(isGuestMode ? null : realWorker?.id);
  const workerRating = isGuestMode ? 4.8 : ratingSummary.data?.average;
  const ratingsCount = isGuestMode ? 127 : ratingSummary.data?.count;



  // Fetch communities from Supabase with real-time updates
  useEffect(() => {
    const fetchCommunities = async () => {
      const {
        data
      } = await supabase.from('communities').select('*').eq('is_active', true).order('name');
      if (data) {
        setCommunities(data);
      }
    };
    fetchCommunities();

    // Set up real-time subscription
    const channel = supabase.channel('communities-changes').on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'communities'
    }, payload => {
      console.log('Communities changed:', payload);
      fetchCommunities();
    }).subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);
  useEffect(() => {
    if (worker) {
      setFullName(worker.full_name || "");
      setPhone(worker.phone || "");
      setUpiId(worker.upi_id || "");
      setUpiQrUrl(worker.upi_qr_url || null);
      setSelectedServices((worker.service_types || []).filter((service: string) => SERVICE_VALUES.has(service)));
      setSelectedCommunities(worker.communities || (worker.community ? [worker.community] : []));
      setPhotoUrl(worker.photo_url || null);
    }
  }, [worker]);
  useEffect(() => {
    if (isGuestMode) {
      // Set demo stats for guest mode
      setCompletedJobs(2);
      setGuestEarnings({ total: 750, today: 250, month: 750 });
      return;
    }
    if (!user) return;
    const workerId = realWorker?.id;
    if (!workerId) return;
    const fetchEarnings = async () => {
      // Count completed jobs from bookings
      const {
        data: bookingsData,
        error: bookingsError
      } = await supabase.from('bookings').select('id, completed_at').eq('worker_id', workerId).eq('status', 'completed');
      if (!bookingsError && bookingsData) {
        setCompletedJobs(bookingsData.length);
      }

      // Earnings totals come from useWorkerPayouts (shared rules, IST, paginated).
    };
    fetchEarnings();
  }, [user, isGuestMode, realWorker?.id]);
  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user || uploadingPhoto) return;

    // Reset input so same file can be re-selected
    event.target.value = '';

    // Validate file type — only JPG, PNG, WebP
    const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
    if (!ALLOWED_TYPES.includes(file.type)) {
      toast({
        title: displayText("Invalid format"),
        description: displayText("Please upload a JPG, PNG, or WebP image"),
        variant: "destructive"
      });
      return;
    }

    // Validate file size (5MB max)
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: displayText("File too large"),
        description: displayText("Image must be less than 5 MB"),
        variant: "destructive"
      });
      return;
    }

    try {
      setUploadingPhoto(true);

      // Get authenticated user ID
      const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
      if (authError || !authUser) throw new Error('Not authenticated');

      // Compress / resize if file > 1 MB
      let uploadFile: File | Blob = file;
      if (file.size > 1 * 1024 * 1024) {
        try {
          uploadFile = await compressImage(file, 1200, 0.8);
          console.log(`Compressed ${file.size} → ${uploadFile.size}`);
        } catch (e) {
          console.warn('Compression failed, uploading original', e);
        }
      }

      // Delete old photo (non-blocking — failure here must not block new upload)
      if (photoUrl) {
        try {
          const oldPath = photoUrl.split('/').pop();
          if (oldPath) {
            await supabase.storage.from('worker-photos').remove([`${authUser.id}/${oldPath}`]);
          }
        } catch (delErr) {
          console.warn('Old photo delete failed (non-blocking):', delErr);
        }
      }

      // Upload new photo
      const fileExt = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const fileName = `${Date.now()}.${fileExt}`;
      const filePath = `${authUser.id}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('worker-photos')
        .upload(filePath, uploadFile, { cacheControl: '3600', upsert: false });
      if (uploadError) throw uploadError;

      // Get public URL
      const { data: { publicUrl } } = supabase.storage.from('worker-photos').getPublicUrl(filePath);

      // Update worker profile
      const workerId = worker?.id || user.id;
      const { error: updateError } = await supabase
        .from('workers')
        .update({ photo_url: publicUrl })
        .eq('id', workerId);
      if (updateError) throw updateError;

      // Optimistic UI update
      setPhotoUrl(publicUrl);
      refetchWorker();

      toast({ title: displayText("✅ Photo updated"), description: displayText("Your profile photo has been saved") });
    } catch (error: any) {
      console.error('Photo upload error:', error);
      toast({
        title: displayText("Upload failed"),
        description: error.message || "Could not upload photo. Please try again.",
        variant: "destructive"
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  /** Resize & compress an image via canvas */
  function compressImage(file: File, maxDim: number, quality: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas not supported'));
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => blob ? resolve(blob) : reject(new Error('Compression failed')),
          'image/jpeg',
          quality
        );
      };
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = URL.createObjectURL(file);
    });
  }
  const handleUpdate = async () => {
    if (!fullName.trim()) {
      toast({
        title: displayText("Error"),
        description: displayText("Name is required"),
        variant: "destructive"
      });
      return;
    }
    if (selectedServices.length === 0) {
      toast({
        title: displayText("Error"),
        description: displayText("Select at least one service"),
        variant: "destructive"
      });
      return;
    }
    if (selectedCommunities.length === 0) {
      toast({
        title: displayText("Error"),
        description: displayText("Select at least one community"),
        variant: "destructive"
      });
      return;
    }
    if (collectUpi && upiId.trim() && !isValidUpi(upiId)) {
      toast({
        title: displayText("UPI ID Required"),
        description: displayText("Please enter a valid UPI ID"),
        variant: "destructive"
      });
      return;
    }
    try {
      setUpdating(true);
      const validServices = selectedServices.filter(service => SERVICE_VALUES.has(service));
      await updateWorker({
        full_name: fullName,
        ...(collectUpi ? { upi_id: upiId.trim() || null } : {}),
        service_types: validServices,
        communities: selectedCommunities,
      } as any);
      toast({
        title: displayText("Success"),
        description: displayText("Profile updated successfully")
      });
      setEditDialogOpen(false);
    } catch (error: any) {
      toast({
        title: displayText("Error"),
        description: displayText(error.message),
        variant: "destructive"
      });
    } finally {
      setUpdating(false);
    }
  };
  const handleLogout = async () => {
    try {
      // Handle guest mode logout
      if (isGuestMode) {
        localStorage.removeItem('guest_mode');
        toast({
          title: displayText("Logged Out"),
          description: displayText("You have exited guest mode")
        });
        navigate("/auth");
        return;
      }

      // Handle regular user logout
      const {
        error
      } = await supabase.auth.signOut();

      // Clear local storage regardless of error
      localStorage.clear();
      localStorage.setItem('language', i18n.language);

      // Navigate to auth page regardless of error
      navigate("/auth");

      // Show appropriate message based on whether logout succeeded
      if (error) {
        console.error('Logout error:', error);
        toast({
          title: displayText("Session Cleared"),
          description: displayText("You have been logged out locally")
        });
      } else {
        toast({
          title: displayText("Logged Out"),
          description: displayText("You have been successfully logged out")
        });
      }
    } catch (error: any) {
      console.error('Logout exception:', error);
      // Clear storage and navigate even on exception
      localStorage.clear();
      localStorage.setItem('language', i18n.language);
      navigate("/auth");
      toast({
        title: displayText("Session Cleared"),
        description: displayText("You have been logged out locally")
      });
    }
  };
  const handleDeleteAccount = async () => {
    if (!user) return;
    try {
      setDeleting(true);

      // Delete worker profile and related data
      const {
        error: deleteError
      } = await supabase.from('workers').delete().eq('id', user.id);
      if (deleteError) throw deleteError;

      // Delete the auth user account
      const {
        error: authError
      } = await supabase.auth.admin.deleteUser(user.id);

      // Sign out (even if delete fails, we should sign out)
      await supabase.auth.signOut();
      toast({
        title: displayText("Account Deleted"),
        description: displayText("Your account has been permanently deleted")
      });
      navigate("/auth");
    } catch (error: any) {
      toast({
        title: displayText("Error"),
        description: error.message || "Failed to delete account",
        variant: "destructive"
      });
    } finally {
      setDeleting(false);
    }
  };
  if (workerLoading) {
    return <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>;
  }
  return <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-card border-b">
        <div className="max-w-2xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" onClick={() => navigate("/home")}>
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <h1 className="text-xl font-semibold">{t('profile.title')}</h1>
          </div>
          
          {/* Account Settings Icon */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={displayText("Account Actions")}>
                <Settings className="w-5 h-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="w-56 bg-background z-50" align="end">
              <DropdownMenuLabel>{displayText("Account Actions")}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              
              <div className="p-1 space-y-1">
                <Button onClick={() => navigate('/test-booking')} variant="ghost" className="w-full justify-start text-sm h-10">
                  <FlaskConical className="w-4 h-4 mr-2" />
                  {practiceText('homeButton')}
                </Button>
                <Button onClick={() => navigate('/contact-support')} variant="ghost" className="w-full justify-start text-sm h-10">
                  <HelpCircle className="w-4 h-4 mr-2" />
                  {displayText("Contact & Support")}
                </Button>
                <Button onClick={() => navigate('/privacy-policy')} variant="ghost" className="w-full justify-start text-sm h-10">
                  <Shield className="w-4 h-4 mr-2" />
                  {displayText("Privacy Policy")}
                </Button>
                <Button onClick={() => navigate('/terms-of-service')} variant="ghost" className="w-full justify-start text-sm h-10">
                  <FileText className="w-4 h-4 mr-2" />
                  {displayText("Terms of Service")}
                </Button>
              </div>

              <DropdownMenuSeparator />
              
              <div className="p-1 space-y-1">
                <Button onClick={handleLogout} variant="ghost" className="w-full justify-start text-sm h-10">
                  <LogOut className="w-4 h-4 mr-2" />
                  {t('profile.logout')}
                </Button>
                
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="ghost" className="w-full justify-start text-destructive hover:text-destructive hover:bg-destructive/10 h-10" disabled={deleting}>
                      <Trash2 className="w-4 h-4 mr-2" />
                      {deleting ? t('common.loading') : t('profile.deleteAccount')}
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>{t('profile.deleteAccount')}?</AlertDialogTitle>
                      <AlertDialogDescription>
                        {t('profile.deleteConfirm')}
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>{t('profile.cancel')}</AlertDialogCancel>
                      <AlertDialogAction onClick={handleDeleteAccount} className="bg-destructive hover:bg-destructive/90">
                        {t('common.delete')}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-2xl mx-auto pb-20">
        {/* Profile Header Card */}
        <div className="relative pt-4">
          {/* Profile Card */}
          <Card className="mx-4 border-0 shadow-xl relative">

            <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="default" size="icon" aria-label="Edit profile" className="absolute top-4 right-4 h-10 w-10 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg ring-2 ring-white z-10">
                  <Pencil className="h-4 w-4" />
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-none w-screen h-[100dvh] sm:max-w-lg sm:h-[100dvh] p-0 gap-0 rounded-none flex flex-col overflow-hidden">
                <DialogHeader className="px-5 pt-5 pb-3 border-b text-left">
                  <DialogTitle>{t('profile.edit')}</DialogTitle>
                  <DialogDescription>
                    {t('profile.profileInfo')}
                  </DialogDescription>
                </DialogHeader>
                <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 bg-muted/30">
                  {/* Profile Photo Upload */}
                  <section className="rounded-2xl bg-card p-4 shadow-sm space-y-3">
                    <Label className="flex items-center gap-2 text-sm font-semibold"><Camera className="w-4 h-4 text-primary" />{displayText("Profile Photo")}</Label>
                    <div className="flex items-center gap-4">
                      <div className="w-20 h-20 rounded-full overflow-hidden bg-muted flex items-center justify-center border-2 border-border">
                        {photoUrl ? (
                          <img src={photoUrl} alt={displayText("Profile")} className="w-full h-full object-cover" />
                        ) : (
                          <Camera className="w-6 h-6 text-muted-foreground" />
                        )}
                      </div>
                      <div className="flex-1">
                        <label htmlFor="edit-photo-upload" className={`inline-flex items-center gap-2 px-4 h-11 rounded-xl text-sm font-medium cursor-pointer transition-all ${uploadingPhoto ? 'bg-muted text-muted-foreground' : 'bg-primary text-primary-foreground hover:bg-primary/90'}`}>
                          {uploadingPhoto ? (
                            <><Loader2 className="w-4 h-4 animate-spin" />{displayText("Uploading...")}</>
                          ) : (
                            <><Camera className="w-4 h-4" />{photoUrl ? displayText("Change Photo") : displayText("Upload Photo")}</>
                          )}
                        </label>
                        <input
                          id="edit-photo-upload"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          disabled={uploadingPhoto}
                          onChange={handlePhotoUpload}
                        />
                        <p className="text-xs text-muted-foreground mt-1">{displayText("JPG or PNG, max 5MB")}</p>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-2xl bg-card p-4 shadow-sm space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-name" className="flex items-center gap-2 text-sm font-semibold"><User className="w-4 h-4 text-primary" />{t('profile.name')}</Label>
                      <Input id="edit-name" className="h-12 rounded-xl text-base" value={fullName} onChange={e => setFullName(e.target.value)} placeholder={t('auth.namePlaceholder')} />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="edit-phone" className="flex items-center gap-2 text-sm font-semibold"><Phone className="w-4 h-4 text-primary" />{t('profile.phone')}</Label>
                      <Input id="edit-phone" className="h-12 rounded-xl text-base" value={phone} readOnly disabled placeholder={displayText("Your mobile number")} />
                      <p className="text-xs text-muted-foreground">{displayText("Phone number cannot be changed")}</p>
                    </div>
                  </section>

                  {/* Payment Details Section */}
                  {collectUpi && <div className="space-y-3">
                    <Label className="flex items-center gap-2">
                      <CreditCard className="w-4 h-4" />
                      {displayText("Payment Details")}
                    </Label>
                    <p className="text-xs text-muted-foreground">{displayText("You can join with only a UPI ID. Your first instant payouts go to your UPI ID once instant UPI payouts are active; until then your earnings stay safe and pending. Add a bank account any time for one daily payout. The Payment Details screen shows the current limits and payout time.")}</p>
                    
                    {/* Manual UPI ID Input */}
                    <div className="space-y-2">
                      <Label htmlFor="edit-upi">{t('auth.upiIdLabel', 'UPI ID')} · {displayText("Optional")}</Label>
                      <Input 
                        id="edit-upi" 
                        type="text" 
                        maxLength={100}
                        placeholder={t('auth.upiPlaceholder', 'e.g., name@paytm')} 
                        value={upiId} 
                        onChange={e => setUpiId(e.target.value)} 
                      />
                    </div>
                  </div>}

                  <button type="button" className="w-full rounded-2xl bg-card p-4 shadow-sm flex items-center gap-3 text-left min-h-[64px]" onClick={() => { setEditDialogOpen(false); navigate('/account-details'); }} data-testid="edit-bank-row">
                    <span className="h-10 w-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0"><CreditCard className="w-5 h-5" /></span>
                    <span className="flex-1 min-w-0"><span className="block font-semibold text-sm">{displayText("Payment Details")}</span>{bankSetup === "none" && <span className="block text-xs text-muted-foreground">{displayText("Add your bank account so Didi Now can pay you.")}</span>}</span>
                    {bankSetup && <BankStatusBadge setup={bankSetup} eligible={bankDetails?.payoutEligible} />}
                    <ChevronRight className="w-5 h-5 text-muted-foreground" />
                  </button>


                  <section className="rounded-2xl bg-card p-4 shadow-sm space-y-2">
                    <Label className="flex items-center gap-2 text-sm font-semibold"><Briefcase className="w-4 h-4 text-primary" />{t('profile.services')}</Label>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" className="w-full h-12 rounded-xl justify-between">
                          <span className="text-muted-foreground">
                            {selectedServices.length > 0 ? displayText('{{count}} selected', { count: selectedServices.length }) : displayText("Select services")}
                          </span>
                          <ChevronDown className="h-4 w-4 opacity-50" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent className="w-full">
                    <DropdownMenuLabel>{displayText("Select Services")}</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {SERVICES.map(service => <DropdownMenuCheckboxItem key={service.value} checked={selectedServices.includes(service.value)} onCheckedChange={checked => {
                        if (checked) {
                          setSelectedServices([...selectedServices, service.value]);
                        } else {
                          setSelectedServices(selectedServices.filter(s => s !== service.value));
                        }
                      }}>
                            {service.icon} {serviceLabel(service.value)}
                          </DropdownMenuCheckboxItem>)}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    {selectedServices.length > 0 && <div className="flex flex-wrap gap-2 mt-2">
                        {selectedServices.map(serviceValue => {
                      const service = SERVICES.find(s => s.value === serviceValue);
                      return <Badge key={serviceValue} variant="secondary" className="gap-1">
                              {serviceLabel(serviceValue)}
                              <X className="h-3 w-3 cursor-pointer" onClick={() => setSelectedServices(selectedServices.filter(s => s !== serviceValue))} />
                            </Badge>;
                    })}
                      </div>}
                  </section>

                  <section className="rounded-2xl bg-card p-4 shadow-sm space-y-2">
                    <Label className="flex items-center gap-2 text-sm font-semibold"><Shield className="w-4 h-4 text-primary" />{t('profile.communities')}</Label>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="outline" className="w-full h-12 rounded-xl justify-between">
                          <span className="text-muted-foreground">
                            {selectedCommunities.length > 0 ? displayText('{{count}} selected', { count: selectedCommunities.length }) : displayText("Select communities")}
                          </span>
                          <ChevronDown className="h-4 w-4 opacity-50" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent className="w-full">
                        <DropdownMenuLabel>{displayText("Select Communities")}</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {communities.map(community => <DropdownMenuCheckboxItem key={community.id} checked={selectedCommunities.includes(community.value)} onCheckedChange={checked => {
                        if (checked) {
                          setSelectedCommunities([...selectedCommunities, community.value]);
                        } else {
                          setSelectedCommunities(selectedCommunities.filter(c => c !== community.value));
                        }
                      }}>
                            {community.name}
                          </DropdownMenuCheckboxItem>)}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    {selectedCommunities.length > 0 && <div className="flex flex-wrap gap-2 mt-2">
                        {selectedCommunities.map(communityValue => {
                      const community = communities.find(c => c.value === communityValue);
                      return <Badge key={communityValue} variant="secondary" className="gap-1">
                              {community?.name}
                              <X className="h-3 w-3 cursor-pointer" onClick={() => setSelectedCommunities(selectedCommunities.filter(c => c !== communityValue))} />
                            </Badge>;
                    })}
                      </div>}
                  </section>
                </div>
                <div className="border-t bg-card px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                  <Button onClick={handleUpdate} disabled={updating} className="w-full h-12 rounded-xl text-base" data-testid="save-profile">
                    {updating ? t('common.loading') : displayText("Save Changes")}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
            <CardContent className="pt-6 pb-6">
              <div className="flex items-start gap-4 mb-6">
                <div className="relative group">
                  <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center shadow-lg border-4 border-white dark:border-gray-800 overflow-hidden">
                    {photoUrl ? <img src={photoUrl} alt={worker?.full_name || "Profile"} className="w-full h-full object-cover" /> : <User className="w-10 h-10 text-primary-foreground" />}
                  </div>
                  <label htmlFor="photo-upload" className="absolute inset-0 flex items-center justify-center bg-black/60 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                    {uploadingPhoto ? <Loader2 className="w-6 h-6 text-white animate-spin" /> : <Camera className="w-6 h-6 text-white" />}
                  </label>
                  <input id="photo-upload" type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoUpload} disabled={uploadingPhoto} className="hidden" />
                </div>
                <div className="flex-1 pt-2">
                  <h2 className="text-2xl font-bold mb-1">{worker?.full_name}</h2>
                  <p className="text-muted-foreground text-sm mb-2 flex items-center gap-1">
                    📱 {worker?.phone}
                  </p>
                  <Badge variant={worker?.is_active ? "default" : "secondary"} className={worker?.is_active ? "bg-green-500 hover:bg-green-600 shadow-sm" : ""}>
                    {worker?.is_active ? t('profile.status.active') : t('profile.status.pending')}
                  </Badge>
                </div>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-3 gap-2 mt-6">
                {/* Today's Earnings - Highlighted */}
                <div className="bg-gradient-to-br from-purple-50 to-violet-50 dark:from-purple-950 dark:to-violet-950 rounded-2xl p-3 border-2 border-purple-200 dark:border-purple-800">
                  <div className="flex items-center justify-center w-10 h-10 rounded-full bg-purple-500 mb-2 mx-auto">
                    <Clock className="w-5 h-5 text-white" />
                  </div>
                  <p className="text-xl font-extrabold text-purple-600 dark:text-purple-400 text-center mb-1">
                    ₹{todayEarnings}
                  </p>
                  <p className="text-[9px] text-muted-foreground font-semibold text-center uppercase tracking-tight leading-tight">
                    {displayText("Today's Earnings")}
                  </p>
                </div>

                <div className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950 dark:to-emerald-950 rounded-2xl p-3 border-2 border-green-100 dark:border-green-900">
                  <div className="flex items-center justify-center w-10 h-10 rounded-full bg-green-500 mb-2 mx-auto">
                    <Wallet className="w-5 h-5 text-white" />
                  </div>
                  <p className="text-xl font-extrabold text-green-600 dark:text-green-400 text-center mb-1">
                    ₹{monthEarnings}
                  </p>
                  <p className="text-[9px] text-muted-foreground font-semibold text-center uppercase tracking-tight leading-tight">
                    {displayText("THIS MONTH")}
                  </p>
                </div>

                <div className="bg-gradient-to-br from-amber-50 to-yellow-50 dark:from-amber-950 dark:to-yellow-950 rounded-2xl p-3 border-2 border-amber-100 dark:border-amber-900">
                  <div className="flex items-center justify-center w-10 h-10 rounded-full bg-amber-500 mb-2 mx-auto">
                    <Star className="w-5 h-5 text-white fill-white" />
                  </div>
                  <p className="text-xl font-extrabold text-amber-600 dark:text-amber-400 text-center mb-1">
                    {ratingsCount === 0 ? <span className="text-base">{displayText("New Worker")}</span> : workerRating?.toFixed(1) ?? "—"}
                  </p>
                  <p className="text-[9px] text-muted-foreground font-semibold text-center uppercase tracking-tight leading-tight">
                    {t('profile.rating')} · {ratingsCount ?? '—'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {bankSetup && (
          <div className="px-4 mt-4 space-y-3"><Button variant="outline" className="h-auto min-h-12 w-full justify-between gap-2 whitespace-normal" onClick={() => navigate('/account-details')}><span className="flex items-center gap-2"><CreditCard className="h-5 w-5" />{displayText("Payment Details")}</span><ChevronRight className="h-5 w-5 shrink-0" /></Button><AddBankDetailsCard bank={bankDetails} onOpen={() => navigate('/account-details')} /></div>
        )}

        {/* Language Selection */}
        <div className="px-4 mt-4">
          <Card className="border-0 shadow-lg">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Languages className="w-5 h-5" />
                {t('profile.language')}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2">
                {[{
                code: 'en',
                label: 'EN',
                toast: displayText("Language changed to English")
              }, {
                code: 'hi',
                label: 'हि',
                toast: 'भाषा हिंदी में बदल गई'
              }, {
                code: 'te',
                label: 'తె',
                toast: 'భాష తెలుగులోకి మార్చబడింది'
              }].map(lang => <button key={lang.code} onClick={() => {
                i18n.changeLanguage(lang.code);
                localStorage.setItem('language', lang.code);
                toast({
                  title: lang.toast
                });
              }} className={`flex-1 py-3 px-4 rounded-xl text-sm font-medium transition-all ${i18n.language === lang.code ? 'bg-primary text-primary-foreground shadow-md' : 'bg-muted text-muted-foreground hover:bg-muted/80'}`}>
                    {lang.label}
                  </button>)}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Priority Score */}
        <div className="px-4 mt-4">
          <PriorityScoreCard worker={isGuestMode && worker ? { ...worker, id: undefined } : worker} />
        </div>
        <div className="px-4 mt-4">
          <ServicePricingEntry communityNames={isGuestMode ? [] : communities.filter(c=>realWorker?.communities?.includes(c.value)).map(c=>c.name)} />
        </div>



        <div className="px-4 mt-4 space-y-4">




          {/* Call Support Button */}
          <a href="tel:8008180018" className="block">
            <Button className="w-full h-12 bg-green-600 hover:bg-green-700 text-white">
              <Phone className="w-5 h-5 mr-2" />
              {displayText("Call Support: 8008180018")}
            </Button>
          </a>
          
          {/* Version - tap 5 times for debug */}
          <p 
            className="text-xs text-center text-muted-foreground cursor-pointer select-none"
            onClick={handleVersionTap}
          >
            {displayText("Version")} {versionLabel(installedVersion)}
          </p>
        </div>
      </main>
      <BottomNav />
    </div>;
}