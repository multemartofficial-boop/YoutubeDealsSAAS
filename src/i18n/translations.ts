import type { DashboardModule, Language } from '../types';

export const TRANSLATIONS: Record<
  Language,
  {
    nav: Record<DashboardModule, string>;
    quickCreate: string;
    searchPlaceholder: string;
    helpTitle: string;
    langSwitch: string;
    dashboard: {
      welcomeTitle: string;
      welcomeSubtitle: string;
      confirmedRevenue: string;
      expectedPipeline: string;
      outstandingInvoices: string;
      activeDeals: string;
      completedCampaigns: string;
      estimatedProfit: string;
      quickStart: string;
      upcomingDeadlines: string;
      complianceAlerts: string;
      recentActivity: string;
      createFirstDeal: string;
    };
    glossary: {
      contractTermHint: string;
      complianceHint: string;
      invoiceHint: string;
      usageRightsHint: string;
    };
  }
> = {
  en: {
    nav: {
      overview: 'Overview',
      deals: 'Deals',
      brands: 'Brands',
      contracts: 'Contracts',
      deliverables: 'Deliverables',
      compliance: 'Compliance Center',
      invoices: 'Invoices',
      payments: 'Payments',
      analytics: 'Analytics',
      'rate-cards': 'Rate Cards',
      documents: 'Documents',
      automations: 'Automations',
      integrations: 'Integrations',
      settings: 'Settings',
    },
    quickCreate: 'Quick Create',
    searchPlaceholder: 'Search brands, deals, contracts, invoices...',
    helpTitle: 'Help & Guide',
    langSwitch: 'বাংলা',
    dashboard: {
      welcomeTitle: 'Your Creator Business Overview',
      welcomeSubtitle: 'Track partnerships, deliverables, disclosures, and confirmed revenue in one connected workspace.',
      confirmedRevenue: 'Confirmed Income',
      expectedPipeline: 'Expected Pipeline',
      outstandingInvoices: 'Awaiting Payment',
      activeDeals: 'Active Deals',
      completedCampaigns: 'Paid Campaigns',
      estimatedProfit: 'Estimated Profit',
      quickStart: 'Setup Checklist',
      upcomingDeadlines: 'Approaching Deadlines',
      complianceAlerts: 'Compliance Review Queue',
      recentActivity: 'Recent Business Activity',
      createFirstDeal: 'Create Your First Deal',
    },
    glossary: {
      contractTermHint:
        'Plain-English tip: Exclusivity means you agree not to promote competing brands for a set time. Usage rights decide if the brand can boost your video as a paid ad.',
      complianceHint:
        'Compliance checks are informational tools and do not constitute legal advice or guarantee compliance with any law or platform policy.',
      invoiceHint:
        'An invoice stays Awaiting Payment until you confirm an actual bank transfer, bKash/Nagad payout, or international wire.',
      usageRightsHint:
        'Organic rights let a brand repost on their social page. Paid ad rights / whitelisting let them spend ad budget behind your post—usually priced higher.',
    },
  },
  bn: {
    nav: {
      overview: 'ওভারভিউ',
      deals: 'ডিলসমূহ',
      brands: 'ব্র্যান্ড তালিকা',
      contracts: 'চুক্তিপত্র',
      deliverables: 'ডেলিভারেবলস',
      compliance: 'কমপ্লায়েন্স সেন্টার',
      invoices: 'ইনভয়েস',
      payments: 'পেমেন্টস',
      analytics: 'আয়-ব্যয় বিশ্লেষণ',
      'rate-cards': 'রেট কার্ড',
      documents: 'ডকুমেন্টস',
      automations: 'অটোমেশন',
      integrations: 'ইন্টিগ্রেশন',
      settings: 'সেটিংস',
    },
    quickCreate: 'দ্রুত তৈরি করুন',
    searchPlaceholder: 'ব্র্যান্ড, ডিল, চুক্তি বা ইনভয়েস খুঁজুন...',
    helpTitle: 'সহায়িকা',
    langSwitch: 'English',
    dashboard: {
      welcomeTitle: 'আপনার ক্রিয়েটর বিজনেস ওভারভিউ',
      welcomeSubtitle: 'স্পনসরশিপ ডিল, ডেলিভারেবল, ডিসক্লোজার এবং নিশ্চিত আয় এক জায়গায় পরিচালনা করুন।',
      confirmedRevenue: 'নিশ্চিত আয়',
      expectedPipeline: 'সম্ভাব্য পাইপলাইন',
      outstandingInvoices: 'বকেয়া পেমেন্ট',
      activeDeals: 'চলমান ডিল',
      completedCampaigns: 'সম্পন্ন ক্যাম্পেইন',
      estimatedProfit: 'আনুমানিক মুনাফা',
      quickStart: 'শুরু করার চেকলিস্ট',
      upcomingDeadlines: 'আসন্ন ডেডলাইন',
      complianceAlerts: 'কমপ্লায়েন্স রিভিউ',
      recentActivity: 'সাম্প্রতিক কার্যক্রম',
      createFirstDeal: 'প্রথম ডিল তৈরি করুন',
    },
    glossary: {
      contractTermHint:
        'সহজ ব্যাখ্যা: এক্সক্লুসিভিটি মানে নির্দিষ্ট সময় আপনি প্রতিদ্বন্দ্বী ব্র্যান্ডের প্রচার করতে পারবেন না। ইউসেজ রাইটস ঠিক করে ব্র্যান্ড আপনার ভিডিও বিজ্ঞাপনে চালাতে পারবে কিনা।',
      complianceHint:
        'কমপ্লায়েন্স চেক শুধুমাত্র তথ্যগত সহায়তার জন্য—এটি আইনি পরামর্শ নয় এবং কোনো আইন বা প্ল্যাটফর্ম নীতিমালার নিশ্চয়তা দেয় না।',
      invoiceHint:
        'ব্যাংক ট্রান্সফার, বিকাশ/নগদ বা আন্তর্জাতিক পেমেন্ট হাতে পাওয়ার পর কনফার্ম করলেই কেবল ইনভয়েস Paid হিসেবে গণ্য হবে।',
      usageRightsHint:
        'অর্গানিক রাইটস মানে ব্র্যান্ডের পেজে রিপোস্ট করার অনুমতি। পেইড অ্যাড/হোয়াইটলিস্টিং রাইটস থাকলে সাধারণত আলাদা ফি নেওয়া হয়।',
    },
  },
};
