Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing

$artifactDir = 'C:\Users\rohan\.gemini\antigravity\brain\721dcc3f-7ccd-499f-bc6c-b602ce92c546'
$destDir = 'C:\faazo\FAZO DEPLOY ECMRSE\customer_dashboard\backend\apps\homepage\seed_banners'
if (-not (Test-Path -LiteralPath $destDir)) {
    New-Item -ItemType Directory -Path $destDir -Force | Out-Null
}

function New-RoundedRectPath {
    param([float]$X, [float]$Y, [float]$W, [float]$H, [float]$R)
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $R * 2
    $path.AddArc($X, $Y, $d, $d, 180, 90)
    $path.AddArc($X + $W - $d, $Y, $d, $d, 270, 90)
    $path.AddArc($X + $W - $d, $Y + $H - $d, $d, $d, 0, 90)
    $path.AddArc($X, $Y + $H - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    return $path
}

function Save-JpegHighQuality {
    param([System.Drawing.Bitmap]$Bitmap, [string]$DestPath, [long]$Quality = 89)
    $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
    $encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
    $encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, $Quality)
    $Bitmap.Save($DestPath, $codec, $encParams)
}

<#
  Places a 16:9 dentist+equipment hero image onto a wider canvas (3.15:1 or 2.27:1) WITHOUT cropping off
  the top of the dentist's head or bottom equipment: fits full height cleanly on the right, samples left
  mint/white tint smoothly across the left space, and softly feathers the seam.
#>
function Save-HeroBannerRightFitted {
    param(
        [string]$SourcePath,
        [string]$DestPath,
        [int]$TargetWidth,
        [int]$TargetHeight,
        [int]$LeftTintR = 237,
        [int]$LeftTintG = 248,
        [int]$LeftTintB = 248
    )

    if (-not (Test-Path -LiteralPath $SourcePath -PathType Leaf)) {
        throw "Source hero image not found: $SourcePath"
    }

    $srcImg = [System.Drawing.Image]::FromFile($SourcePath)
    $bmp = New-Object System.Drawing.Bitmap($TargetWidth, $TargetHeight, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

        $leftColor = [System.Drawing.Color]::FromArgb(255, $LeftTintR, $LeftTintG, $LeftTintB)
        $midWhite = [System.Drawing.Color]::FromArgb(255, 250, 253, 253)
        $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
            (New-Object System.Drawing.Point(0, 0)),
            (New-Object System.Drawing.Point($TargetWidth, 0)),
            $leftColor,
            $midWhite
        )
        $g.FillRectangle($bgBrush, 0, 0, $TargetWidth, $TargetHeight)
        $bgBrush.Dispose()

        # Fit entire source height so zero vertical cropping happens to faces/equipment
        $drawH = $TargetHeight
        $drawW = [int]([Math]::Round(($srcImg.Width / [double]$srcImg.Height) * $drawH))
        $drawX = $TargetWidth - $drawW
        $g.DrawImage($srcImg, $drawX, 0, $drawW, $drawH)

        # Feather left edge of the photo seamlessly into the mint-white left zone
        $featherW = [int]([Math]::Round($TargetWidth * 0.16))
        if ($drawX -gt 0 -and $featherW -gt 8) {
            $fadeRect = New-Object System.Drawing.Rectangle($drawX, 0, $featherW, $TargetHeight)
            $fadeBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
                $fadeRect,
                [System.Drawing.Color]::FromArgb(255, 246, 251, 251),
                [System.Drawing.Color]::FromArgb(0, 246, 251, 251),
                0.0
            )
            $g.FillRectangle($fadeBrush, $fadeRect)
            $fadeBrush.Dispose()
        }

        Save-JpegHighQuality -Bitmap $bmp -DestPath $DestPath -Quality 89
    } finally {
        $g.Dispose()
        $bmp.Dispose()
        $srcImg.Dispose()
    }
}

<#
  Extracts the crisp middle banner strip from AI-composed promo graphics (promo_engage_1 / promo_engage_3)
  without clipping any text or heads, centering seamlessly onto 1800x400 or 2048x902.
#>
function Save-PromoGraphicStrip {
    param(
        [string]$SourcePath,
        [string]$DestPath,
        [int]$TargetWidth,
        [int]$TargetHeight,
        [double]$StripTopFrac = 0.24,
        [double]$StripBottomFrac = 0.76
    )

    if (-not (Test-Path -LiteralPath $SourcePath -PathType Leaf)) {
        throw "Source promo graphic not found: $SourcePath"
    }

    $srcImg = [System.Drawing.Image]::FromFile($SourcePath)
    $bmp = New-Object System.Drawing.Bitmap($TargetWidth, $TargetHeight, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

        $targetRatio = $TargetWidth / [double]$TargetHeight
        $srcRatio = $srcImg.Width / [double]$srcImg.Height

        if ($targetRatio -le 2.5) {
            # Mobile 2.27:1: gentle center crop of 16:9 keeps whole strip + soft pastel top/bottom intact
            $cropW = $srcImg.Width
            $cropH = [int]([Math]::Round($cropW / $targetRatio))
            $cropY = [int]([Math]::Round(($srcImg.Height - $cropH) / 2.0))
            $srcRect = New-Object System.Drawing.Rectangle(0, $cropY, $cropW, $cropH)
            $destRect = New-Object System.Drawing.Rectangle(0, 0, $TargetWidth, $TargetHeight)
            $g.DrawImage($srcImg, $destRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
        } else {
            # Desktop 4.5:1: fill soft mint gradient backdrop and fit the intact center strip cleanly
            $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
                (New-Object System.Drawing.Point(0, 0)),
                (New-Object System.Drawing.Point($TargetWidth, $TargetHeight)),
                [System.Drawing.Color]::FromArgb(255, 228, 245, 245),
                [System.Drawing.Color]::FromArgb(255, 238, 249, 249)
            )
            $g.FillRectangle($bgBrush, 0, 0, $TargetWidth, $TargetHeight)
            $bgBrush.Dispose()

            $sy = [int]([Math]::Round($srcImg.Height * $StripTopFrac))
            $sh = [int]([Math]::Round($srcImg.Height * ($StripBottomFrac - $StripTopFrac)))
            $drawH = $TargetHeight
            $drawW = [int]([Math]::Round(($srcImg.Width / [double]$sh) * $drawH))
            if ($drawW -gt $TargetWidth) {
                $drawW = $TargetWidth
                $drawH = [int]([Math]::Round(($sh / [double]$srcImg.Width) * $drawW))
            }
            $drawX = [int]([Math]::Round(($TargetWidth - $drawW) / 2.0))
            $drawY = [int]([Math]::Round(($TargetHeight - $drawH) / 2.0))
            $srcRect = New-Object System.Drawing.Rectangle(0, $sy, $srcImg.Width, $sh)
            $destRect = New-Object System.Drawing.Rectangle($drawX, $drawY, $drawW, $drawH)
            $g.DrawImage($srcImg, $destRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
        }

        Save-JpegHighQuality -Bitmap $bmp -DestPath $DestPath -Quality 89
    } finally {
        $g.Dispose()
        $bmp.Dispose()
        $srcImg.Dispose()
    }
}

<#
  Composes a crisp commercial FAAZO promotional banner (Desktop 1800x400 or Mobile 2048x902)
  combining our real AI dentist/equipment photography on the right with sharp offer badge,
  headline, subtitle, and CTA pill on the left.
#>
function Save-CommercialPromoBanner {
    param(
        [string]$PhotoPath,
        [string]$DestPath,
        [int]$TargetWidth,
        [int]$TargetHeight,
        [string]$BadgeText,
        [string]$Headline,
        [string]$Subheadline,
        [string]$OfferPill,
        [string]$CtaText = 'Shop Now',
        [bool]$DarkTheme = $false,
        [double]$PhotoCropScale = 1.0
    )

    if (-not (Test-Path -LiteralPath $PhotoPath -PathType Leaf)) {
        throw "Photo source not found: $PhotoPath"
    }

    $srcImg = [System.Drawing.Image]::FromFile($PhotoPath)
    $bmp = New-Object System.Drawing.Bitmap($TargetWidth, $TargetHeight, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    try {
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

        $isDesktop = ($TargetWidth / [double]$TargetHeight) -gt 3.0
        $cLeft = if ($DarkTheme) { [System.Drawing.Color]::FromArgb(255, 0, 74, 80) } else { [System.Drawing.Color]::FromArgb(255, 229, 246, 246) }
        $cRight = if ($DarkTheme) { [System.Drawing.Color]::FromArgb(255, 0, 102, 112) } else { [System.Drawing.Color]::FromArgb(255, 250, 253, 253) }

        $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
            (New-Object System.Drawing.Point(0, 0)),
            (New-Object System.Drawing.Point($TargetWidth, 0)),
            $cLeft,
            $cRight
        )
        $g.FillRectangle($bgBrush, 0, 0, $TargetWidth, $TargetHeight)
        $bgBrush.Dispose()

        # Decorative soft circles on backdrop
        $accentAlpha = if ($DarkTheme) { 26 } else { 42 }
        $accentBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb($accentAlpha, 0, 150, 160))
        $g.FillEllipse($accentBrush, [float](-$TargetWidth * 0.06), [float](-$TargetHeight * 0.35), [float]($TargetHeight * 1.15), [float]($TargetHeight * 1.15))
        $accentBrush.Dispose()

        # Draw photo on right half cleanly without clipping vertical height
        $photoDrawH = [int]([Math]::Round($TargetHeight * $PhotoCropScale))
        $photoDrawW = [int]([Math]::Round(($srcImg.Width / [double]$srcImg.Height) * $photoDrawH))
        $photoX = $TargetWidth - $photoDrawW
        $photoY = [int]([Math]::Round(($TargetHeight - $photoDrawH) / 2.0))
        $g.DrawImage($srcImg, $photoX, $photoY, $photoDrawW, $photoDrawH)

        # Feather transition from left gradient card into photo, guaranteeing high text contrast
        $minSolid = [int]([Math]::Round($TargetWidth * $(if ($isDesktop) { 0.50 } else { 0.44 })))
        $blendStart = [Math]::Max($minSolid, $photoX)
        $blendWidth = [int]([Math]::Round($TargetWidth * 0.22))
        $solidColor = if ($DarkTheme) { [System.Drawing.Color]::FromArgb(255, 0, 78, 84) } else { [System.Drawing.Color]::FromArgb(255, 236, 249, 249) }
        $transColor = [System.Drawing.Color]::FromArgb(0, $solidColor.R, $solidColor.G, $solidColor.B)

        if ($blendStart -gt 0) {
            $leftSolid = New-Object System.Drawing.SolidBrush($solidColor)
            $g.FillRectangle($leftSolid, 0, 0, $blendStart + 2, $TargetHeight)
            $leftSolid.Dispose()
        }
        $fadeRect = New-Object System.Drawing.Rectangle($blendStart, 0, $blendWidth, $TargetHeight)
        $fadeBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush($fadeRect, $solidColor, $transColor, 0.0)
        $g.FillRectangle($fadeBrush, $fadeRect)
        $fadeBrush.Dispose()

        # Typography scaling cleanly between Desktop (1800x400) & Mobile (2048x902)
        $scale = $TargetHeight / 400.0
        $padX = [float](76.0 * $scale)
        if ($isDesktop) { $padX = 88.0 }

        $badgeFontSize = if ($isDesktop) { 15.0 } else { 28.0 }
        $headFontSize  = if ($isDesktop) { 42.0 } else { 78.0 }
        $subFontSize   = if ($isDesktop) { 18.0 } else { 34.0 }
        $pillFontSize  = if ($isDesktop) { 17.0 } else { 32.0 }

        $badgeFont = New-Object System.Drawing.Font('Segoe UI', $badgeFontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
        $headFont  = New-Object System.Drawing.Font('Segoe UI', $headFontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
        $subFont   = New-Object System.Drawing.Font('Segoe UI', $subFontSize, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
        $pillFont  = New-Object System.Drawing.Font('Segoe UI', $pillFontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)

        $yBadge = if ($isDesktop) { 56.0 } else { 155.0 }
        $yHead  = if ($isDesktop) { 102.0 } else { 245.0 }
        $ySub   = if ($isDesktop) { 164.0 } else { 365.0 }
        $yCta   = if ($isDesktop) { 218.0 } else { 475.0 }

        # Top badge pill
        $badgeSize = $g.MeasureString($BadgeText, $badgeFont)
        $bPadX = if ($isDesktop) { 18.0 } else { 32.0 }
        $bH = if ($isDesktop) { 30.0 } else { 54.0 }
        $badgeBg = if ($DarkTheme) { [System.Drawing.Color]::FromArgb(255, 191, 232, 232) } else { [System.Drawing.Color]::FromArgb(255, 0, 95, 99) }
        $badgeFg = if ($DarkTheme) { [System.Drawing.Color]::FromArgb(255, 0, 65, 70) } else { [System.Drawing.Color]::White }
        $bPath = New-RoundedRectPath -X $padX -Y $yBadge -W ($badgeSize.Width + $bPadX * 2) -H $bH -R ($bH / 2.0)
        $bBrush = New-Object System.Drawing.SolidBrush($badgeBg)
        $g.FillPath($bBrush, $bPath)
        $bBrush.Dispose()
        $bPath.Dispose()

        $bfBrush = New-Object System.Drawing.SolidBrush($badgeFg)
        $g.DrawString($BadgeText, $badgeFont, $bfBrush, ($padX + $bPadX), ($yBadge + ($bH - $badgeSize.Height) / 2.0))
        $bfBrush.Dispose()

        # Headline + Subheadline
        $headBrush = New-Object System.Drawing.SolidBrush($(if ($DarkTheme) { [System.Drawing.Color]::White } else { [System.Drawing.Color]::FromArgb(255, 15, 23, 42) }))
        $g.DrawString($Headline, $headFont, $headBrush, $padX, $yHead)
        $headBrush.Dispose()

        $subBrush = New-Object System.Drawing.SolidBrush($(if ($DarkTheme) { [System.Drawing.Color]::FromArgb(255, 204, 241, 241) } else { [System.Drawing.Color]::FromArgb(255, 51, 65, 85) }))
        $g.DrawString($Subheadline, $subFont, $subBrush, $padX, $ySub)
        $subBrush.Dispose()

        # Highlight Offer Pill + CTA Pill
        $offerSize = $g.MeasureString($OfferPill, $pillFont)
        $pPadX = if ($isDesktop) { 22.0 } else { 40.0 }
        $pH = if ($isDesktop) { 44.0 } else { 82.0 }
        $offerBg = if ($DarkTheme) { [System.Drawing.Color]::FromArgb(255, 245, 158, 11) } else { [System.Drawing.Color]::FromArgb(255, 0, 102, 112) }
        $offerFg = [System.Drawing.Color]::White
        $oPath = New-RoundedRectPath -X $padX -Y $yCta -W ($offerSize.Width + $pPadX * 2) -H $pH -R ($pH / 2.0)
        $oBrush = New-Object System.Drawing.SolidBrush($offerBg)
        $g.FillPath($oBrush, $oPath)
        $oBrush.Dispose()
        $oPath.Dispose()

        $ofBrush = New-Object System.Drawing.SolidBrush($offerFg)
        $g.DrawString($OfferPill, $pillFont, $ofBrush, ($padX + $pPadX), ($yCta + ($pH - $offerSize.Height) / 2.0))
        $ofBrush.Dispose()

        $ctaX = $padX + $offerSize.Width + ($pPadX * 2) + $(if ($isDesktop) { 14.0 } else { 24.0 })
        $ctaLabel = "$CtaText >"
        $ctaSize = $g.MeasureString($ctaLabel, $pillFont)
        $ctaBg = [System.Drawing.Color]::White
        $ctaFg = [System.Drawing.Color]::FromArgb(255, 0, 95, 99)
        $cPath = New-RoundedRectPath -X $ctaX -Y $yCta -W ($ctaSize.Width + $pPadX * 2) -H $pH -R ($pH / 2.0)
        $cBrush = New-Object System.Drawing.SolidBrush($ctaBg)
        $g.FillPath($cBrush, $cPath)
        $cBrush.Dispose()
        $cBorder = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(140, 0, 102, 112), $(if ($isDesktop) { 1.5 } else { 3.0 }))
        $g.DrawPath($cBorder, $cPath)
        $cBorder.Dispose()
        $cPath.Dispose()

        $cfBrush = New-Object System.Drawing.SolidBrush($ctaFg)
        $g.DrawString($ctaLabel, $pillFont, $cfBrush, ($ctaX + $pPadX), ($yCta + ($pH - $ctaSize.Height) / 2.0))
        $cfBrush.Dispose()

        $badgeFont.Dispose(); $headFont.Dispose(); $subFont.Dispose(); $pillFont.Dispose()
        Save-JpegHighQuality -Bitmap $bmp -DestPath $DestPath -Quality 89
    } finally {
        $g.Dispose()
        $bmp.Dispose()
        $srcImg.Dispose()
    }
}

# ── 1. 4 Engaging Hero Banners (Desktop 1890x600 [3.15:1] + Mobile 2048x902 [2.27:1]) ──
$h1 = Join-Path $artifactDir 'hero_engage_1_1796825278102.jpg'
$h2 = Join-Path $artifactDir 'hero_engage_2_1796825296566.jpg'
$h3 = Join-Path $artifactDir 'hero_engage_3_1796825289866.jpg'
$h4 = Join-Path $artifactDir 'hero_engage_4_1796825280852.jpg'

Save-HeroBannerRightFitted -SourcePath $h1 -DestPath (Join-Path $destDir 'hero-1-desktop.jpg') -TargetWidth 1890 -TargetHeight 600 -LeftTintR 228 -LeftTintG 246 -LeftTintB 246
Save-HeroBannerRightFitted -SourcePath $h1 -DestPath (Join-Path $destDir 'hero-1-mobile.jpg')  -TargetWidth 2048 -TargetHeight 902 -LeftTintR 228 -LeftTintG 246 -LeftTintB 246

Save-HeroBannerRightFitted -SourcePath $h2 -DestPath (Join-Path $destDir 'hero-2-desktop.jpg') -TargetWidth 1890 -TargetHeight 600 -LeftTintR 224 -LeftTintG 241 -LeftTintB 243
Save-HeroBannerRightFitted -SourcePath $h2 -DestPath (Join-Path $destDir 'hero-2-mobile.jpg')  -TargetWidth 2048 -TargetHeight 902 -LeftTintR 224 -LeftTintG 241 -LeftTintB 243

Save-HeroBannerRightFitted -SourcePath $h3 -DestPath (Join-Path $destDir 'hero-3-desktop.jpg') -TargetWidth 1890 -TargetHeight 600 -LeftTintR 236 -LeftTintG 246 -LeftTintB 247
Save-HeroBannerRightFitted -SourcePath $h3 -DestPath (Join-Path $destDir 'hero-3-mobile.jpg')  -TargetWidth 2048 -TargetHeight 902 -LeftTintR 236 -LeftTintG 246 -LeftTintB 247

Save-HeroBannerRightFitted -SourcePath $h4 -DestPath (Join-Path $destDir 'hero-4-desktop.jpg') -TargetWidth 1890 -TargetHeight 600 -LeftTintR 232 -LeftTintG 245 -LeftTintB 245
Save-HeroBannerRightFitted -SourcePath $h4 -DestPath (Join-Path $destDir 'hero-4-mobile.jpg')  -TargetWidth 2048 -TargetHeight 902 -LeftTintR 232 -LeftTintG 245 -LeftTintB 245

# ── 2. 8 Engaging Promotional Banners (Desktop 1800x400 [4.5:1] + Mobile 2048x902 [2.27:1]) ──
$pe1 = Join-Path $artifactDir 'promo_engage_1_1796825291971.jpg'
$pe3 = Join-Path $artifactDir 'promo_engage_3_1796825315869.jpg'
$eq1 = Join-Path $artifactDir 'hero_banner_1_handpieces_1796824872283.jpg'
$eq2 = Join-Path $artifactDir 'hero_banner_2_clinic_chair_final_1796824915479.jpg'
$eq3 = Join-Path $artifactDir 'hero_banner_3_implants_1796824878911.jpg'
$eq4 = Join-Path $artifactDir 'promo_banner_1_endodontics_1796824890046.jpg'
$eq5 = Join-Path $artifactDir 'promo_banner_2_sterilization_1796824878670.jpg'

# Promo 1: Mega Clinic Sale (AI Dentist + Loupes Graphic)
Save-PromoGraphicStrip -SourcePath $pe1 -DestPath (Join-Path $destDir 'promo-1-desktop.jpg') -TargetWidth 1800 -TargetHeight 400 -StripTopFrac 0.24 -StripBottomFrac 0.76
Save-PromoGraphicStrip -SourcePath $pe1 -DestPath (Join-Path $destDir 'promo-1-mobile.jpg')  -TargetWidth 2048 -TargetHeight 902

# Promo 2: Clinic Upgrade Operatory Chairs (AI Dentist + Chair Graphic)
Save-PromoGraphicStrip -SourcePath $pe3 -DestPath (Join-Path $destDir 'promo-2-desktop.jpg') -TargetWidth 1800 -TargetHeight 400 -StripTopFrac 0.29 -StripBottomFrac 0.71
Save-PromoGraphicStrip -SourcePath $pe3 -DestPath (Join-Path $destDir 'promo-2-mobile.jpg')  -TargetWidth 2048 -TargetHeight 902

# Promo 3: New Launch Endodontics & Loupes
Save-CommercialPromoBanner -PhotoPath $eq4 -DestPath (Join-Path $destDir 'promo-3-desktop.jpg') -TargetWidth 1800 -TargetHeight 400 `
    -BadgeText 'NEW ARRIVAL' -Headline 'ENDO & SURGICAL OPTICS' -Subheadline 'Wireless Endo Motors, Loupes & Curing Lights' -OfferPill 'UP TO 30% OFF' -CtaText 'Explore' -DarkTheme $true
Save-CommercialPromoBanner -PhotoPath $eq4 -DestPath (Join-Path $destDir 'promo-3-mobile.jpg') -TargetWidth 2048 -TargetHeight 902 `
    -BadgeText 'NEW ARRIVAL' -Headline 'ENDO & OPTICS' -Subheadline 'Wireless Endo Motors & Loupes' -OfferPill 'UP TO 30% OFF' -CtaText 'Explore' -DarkTheme $true

# Promo 4: Handpieces & Diamond Burs Combo
Save-CommercialPromoBanner -PhotoPath $eq1 -DestPath (Join-Path $destDir 'promo-4-desktop.jpg') -TargetWidth 1800 -TargetHeight 400 `
    -BadgeText 'HOT CLINIC OFFER' -Headline 'TITANIUM HANDPIECES' -Subheadline 'Precision High-Speed Turbines & Rotary Burs' -OfferPill 'FLAT 25% OFF' -CtaText 'Shop Deals' -DarkTheme $false
Save-CommercialPromoBanner -PhotoPath $eq1 -DestPath (Join-Path $destDir 'promo-4-mobile.jpg') -TargetWidth 2048 -TargetHeight 902 `
    -BadgeText 'HOT OFFER' -Headline 'HANDPIECE DEALS' -Subheadline 'Titanium Turbines & Rotary Burs' -OfferPill 'FLAT 25% OFF' -CtaText 'Shop Now' -DarkTheme $false

# Promo 5 (Standalone - Promotional Section): Implant & Restorative Collection
Save-CommercialPromoBanner -PhotoPath $h3 -DestPath (Join-Path $destDir 'promo-5-desktop.jpg') -TargetWidth 1800 -TargetHeight 400 `
    -BadgeText 'FEATURED CLINIC SERIES' -Headline 'IMPLANT & RESTORATIVE' -Subheadline 'Titanium Fixtures, Ceramic Crowns & Composites' -OfferPill 'SAVE UP TO 35%' -CtaText 'View Range' -DarkTheme $false
Save-CommercialPromoBanner -PhotoPath $h3 -DestPath (Join-Path $destDir 'promo-5-mobile.jpg') -TargetWidth 2048 -TargetHeight 902 `
    -BadgeText 'FEATURED SERIES' -Headline 'IMPLANT SYSTEMS' -Subheadline 'Fixtures, Crowns & Composites' -OfferPill 'SAVE 35%' -CtaText 'Explore' -DarkTheme $false

# Promo 6 (Standalone - Below Most Searched): Digital 3D Imaging & Operatory
Save-CommercialPromoBanner -PhotoPath $h1 -DestPath (Join-Path $destDir 'promo-6-desktop.jpg') -TargetWidth 1800 -TargetHeight 400 `
    -BadgeText 'NEW TECHNOLOGY' -Headline 'SMART 3D CLINIC SUITE' -Subheadline 'Wireless Intraoral Scanners & Modern Dental Chairs' -OfferPill 'CLINIC EMI OFFERS' -CtaText 'Upgrade' -DarkTheme $true
Save-CommercialPromoBanner -PhotoPath $h1 -DestPath (Join-Path $destDir 'promo-6-mobile.jpg') -TargetWidth 2048 -TargetHeight 902 `
    -BadgeText 'NEW TECH' -Headline 'SMART 3D SUITE' -Subheadline '3D Scanners & Operatory Units' -OfferPill 'SPECIAL OFFERS' -CtaText 'Upgrade' -DarkTheme $true

# Promo 7 (Standalone - Below Most Searched): Sterilization & Ultrasonic Care
Save-CommercialPromoBanner -PhotoPath $eq5 -DestPath (Join-Path $destDir 'promo-7-desktop.jpg') -TargetWidth 1800 -TargetHeight 400 `
    -BadgeText 'BEST SELLERS' -Headline 'STERILIZATION & SCALERS' -Subheadline 'Ultrasonic Units, Instrument Cassettes & Trays' -OfferPill 'EXTRA 15% OFF' -CtaText 'Shop Care' -DarkTheme $false
Save-CommercialPromoBanner -PhotoPath $eq5 -DestPath (Join-Path $destDir 'promo-7-mobile.jpg') -TargetWidth 2048 -TargetHeight 902 `
    -BadgeText 'BEST SELLERS' -Headline 'STERILIZATION KIT' -Subheadline 'Scalers, Cassettes & Trays' -OfferPill 'EXTRA 15% OFF' -CtaText 'Shop Care' -DarkTheme $false

# Promo 8 (Standalone - Below Most Searched): Autoclave & Clinical Hygiene
Save-CommercialPromoBanner -PhotoPath $h4 -DestPath (Join-Path $destDir 'promo-8-desktop.jpg') -TargetWidth 1800 -TargetHeight 400 `
    -BadgeText 'FLASH DEAL' -Headline 'CLASS-B AUTOCLAVE PRO' -Subheadline 'Trusted Infection Control Equipment for Modern Clinics' -OfferPill 'FREE DELIVERY' -CtaText 'Order Today' -DarkTheme $true
Save-CommercialPromoBanner -PhotoPath $h4 -DestPath (Join-Path $destDir 'promo-8-mobile.jpg') -TargetWidth 2048 -TargetHeight 902 `
    -BadgeText 'FLASH DEAL' -Headline 'AUTOCLAVE PRO' -Subheadline 'Infection Control & Hygiene Gear' -OfferPill 'FREE DELIVERY' -CtaText 'Order Now' -DarkTheme $true

Write-Host "Successfully built 4 engaging Hero Banners and 8 engaging Promotional Banners in $destDir" -ForegroundColor Green
