'use client';

import React, { useState } from 'react';
import { Bell, Smartphone, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';

interface PushPhonePreviewProps {
  title: string;
  body: string;
  imageUrl?: string;
  actionUrl?: string;
  category?: string;
}

export const PushPhonePreview: React.FC<PushPhonePreviewProps> = ({
  title,
  body,
  imageUrl,
  actionUrl,
  category = 'OFFERS',
}) => {
  const [platform, setPlatform] = useState<'android' | 'ios'>('android');
  const [expanded, setExpanded] = useState(true);

  const displayTitle = title.trim() || 'Flash Dental Offer on Endodontics';
  const displayBody =
    body.trim() ||
    'Save up to 25% on clinical endo files & apex locators today. Limited stock available for verified practices.';
  const cleanImg = (imageUrl || '').trim();

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h4 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-[#005B63]" />
            Live Device Preview
          </h4>
          <p className="text-[11px] text-slate-500">
            Inspect Android & iPhone rendering, truncation & image banner
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setPlatform('android')}
              className={`px-2.5 py-1 rounded-md transition ${
                platform === 'android'
                  ? 'bg-white text-[#005B63] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              Android
            </button>
            <button
              type="button"
              onClick={() => setPlatform('ios')}
              className={`px-2.5 py-1 rounded-md transition ${
                platform === 'ios'
                  ? 'bg-white text-[#005B63] shadow-2xs'
                  : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              iPhone
            </button>
          </div>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            {expanded ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" /> Collapse
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" /> Expand
              </>
            )}
          </button>
        </div>
      </div>

      {/* Simulated Device Screen */}
      <div
        className={`rounded-2xl p-4 transition-all ${
          platform === 'ios'
            ? 'bg-gradient-to-br from-slate-900 via-slate-800 to-cyan-950 text-white'
            : 'bg-gradient-to-b from-slate-100 to-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between text-[10px] opacity-75 mb-4 px-1 font-medium">
          <span>9:41 IST</span>
          <span>FAAZO • {platform === 'ios' ? 'iOS Lock Screen' : 'Android Shade'}</span>
        </div>

        {platform === 'android' ? (
          <div className="bg-white rounded-2xl p-3.5 shadow-md border border-slate-100">
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-[#005B63] flex items-center justify-center">
                  <Bell className="w-2.5 h-2.5 text-white" />
                </span>
                <span className="text-[11px] font-semibold text-[#005B63]">FAAZO</span>
                <span className="text-[10px] text-slate-400">• now</span>
              </div>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-medium">
                {category === 'NEW_ARRIVALS' ? 'New Arrivals' : 'Offers'}
              </span>
            </div>

            <div className="flex items-start gap-2.5">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-bold text-slate-900 leading-snug">
                  {displayTitle}
                </p>
                <p
                  className={`text-xs text-slate-600 mt-0.5 leading-relaxed ${
                    expanded ? '' : 'line-clamp-1'
                  }`}
                >
                  {displayBody}
                </p>
              </div>
              {cleanImg && !expanded && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={cleanImg}
                  alt="Preview thumbnail"
                  className="w-10 h-10 rounded-lg object-cover shrink-0 border border-slate-100"
                />
              )}
            </div>

            {cleanImg && expanded && (
              <div className="mt-2.5 rounded-xl overflow-hidden border border-slate-100 bg-slate-50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={cleanImg}
                  alt="Campaign banner"
                  className="w-full h-36 object-cover"
                />
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white/15 backdrop-blur-md border border-white/20 rounded-2xl p-3.5 shadow-lg text-white">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#006670] flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                <Bell className="w-4 h-4 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold tracking-tight truncate">
                    {displayTitle}
                  </span>
                  <span className="text-[10px] text-white/70 shrink-0">now</span>
                </div>
                <p
                  className={`text-xs text-white/90 mt-0.5 leading-relaxed ${
                    expanded ? '' : 'line-clamp-2'
                  }`}
                >
                  {displayBody}
                </p>
              </div>
              {cleanImg && !expanded && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={cleanImg}
                  alt="iOS thumbnail"
                  className="w-9 h-9 rounded-md object-cover shrink-0"
                />
              )}
            </div>

            {cleanImg && expanded && (
              <div className="mt-2.5 rounded-xl overflow-hidden border border-white/15 bg-black/20">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={cleanImg}
                  alt="iOS attachment"
                  className="w-full h-36 object-cover"
                />
              </div>
            )}
          </div>
        )}

        <div className="mt-3 flex items-center justify-between text-[11px] opacity-80 px-1">
          <span className="flex items-center gap-1 truncate">
            <ExternalLink className="w-3 h-3 shrink-0" />
            Opens: <code className="font-mono">{actionUrl || '/'}</code>
          </span>
          <span>
            {displayTitle.length}/120 • {displayBody.length} chars
          </span>
        </div>
      </div>
    </div>
  );
};
