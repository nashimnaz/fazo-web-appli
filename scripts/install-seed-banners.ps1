Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Drawing

$artifactDir = 'C:\Users\rohan\.gemini\antigravity\brain\721dcc3f-7ccd-499f-bc6c-b602ce92c546'
$destDir = 'C:\faazo\FAZO DEPLOY ECMRSE\customer_dashboard\backend\apps\homepage\seed_banners'
if (-not (Test-Path -LiteralPath $destDir)) {
    New-Item -ItemType Directory -Path $destDir -Force | Out-Null
}

function Save-CroppedBannerJpeg {
    param(
        [string]$SourcePath,
        [string]$DestPath,
        [int]$TargetWidth,
        [int]$TargetHeight,
        [double]$VerticalFocus = 0.50,
        [long]$Quality = 88
    )

    if (-not (Test-Path -LiteralPath $SourcePath -PathType Leaf)) {
        throw "Source AI banner image not found: $SourcePath"
    }

    $srcImg = [System.Drawing.Image]::FromFile($SourcePath)
    try {
        $targetRatio = $TargetWidth / [double]$TargetHeight
        $srcRatio = $srcImg.Width / [double]$srcImg.Height

        if ($srcRatio -gt $targetRatio) {
            # Source is wider -> crop horizontally centered
            $cropH = $srcImg.Height
            $cropW = [int]([Math]::Round($cropH * $targetRatio))
            $cropX = [int]([Math]::Round(($srcImg.Width - $cropW) / 2.0))
            $cropY = 0
        } else {
            # Source is taller -> crop vertically around VerticalFocus
            $cropW = $srcImg.Width
            $cropH = [int]([Math]::Round($cropW / $targetRatio))
            $maxY = [Math]::Max(0, $srcImg.Height - $cropH)
            $cropX = 0
            $cropY = [int]([Math]::Round($maxY * $VerticalFocus))
        }

        $bmp = New-Object System.Drawing.Bitmap($TargetWidth, $TargetHeight, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
        $g = [System.Drawing.Graphics]::FromImage($bmp)
        try {
            $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
            $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

            $destRect = New-Object System.Drawing.Rectangle(0, 0, $TargetWidth, $TargetHeight)
            $srcRect = New-Object System.Drawing.Rectangle($cropX, $cropY, $cropW, $cropH)
            $g.DrawImage($srcImg, $destRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)

            $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
            $encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
            $encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, $Quality)
            $bmp.Save($DestPath, $codec, $encParams)
        } finally {
            $g.Dispose()
            $bmp.Dispose()
        }
    } finally {
        $srcImg.Dispose()
    }
}

$hero1 = Join-Path $artifactDir 'hero_banner_1_handpieces_1796824872283.jpg'
$hero2 = Join-Path $artifactDir 'hero_banner_2_clinic_chair_final_1796824915479.jpg'
$hero3 = Join-Path $artifactDir 'hero_banner_3_implants_1796824878911.jpg'
$promo1 = Join-Path $artifactDir 'promo_banner_1_endodontics_1796824890046.jpg'
$promo2 = Join-Path $artifactDir 'promo_banner_2_sterilization_1796824878670.jpg'

# 3 Hero Banners: Desktop (3.15:1 -> 1890x600) & Mobile (2.27:1 -> 2048x902)
Save-CroppedBannerJpeg -SourcePath $hero1 -DestPath (Join-Path $destDir 'hero-1-desktop.jpg') -TargetWidth 1890 -TargetHeight 600 -VerticalFocus 0.56
Save-CroppedBannerJpeg -SourcePath $hero1 -DestPath (Join-Path $destDir 'hero-1-mobile.jpg')  -TargetWidth 2048 -TargetHeight 902 -VerticalFocus 0.54

Save-CroppedBannerJpeg -SourcePath $hero2 -DestPath (Join-Path $destDir 'hero-2-desktop.jpg') -TargetWidth 1890 -TargetHeight 600 -VerticalFocus 0.48
Save-CroppedBannerJpeg -SourcePath $hero2 -DestPath (Join-Path $destDir 'hero-2-mobile.jpg')  -TargetWidth 2048 -TargetHeight 902 -VerticalFocus 0.48

Save-CroppedBannerJpeg -SourcePath $hero3 -DestPath (Join-Path $destDir 'hero-3-desktop.jpg') -TargetWidth 1890 -TargetHeight 600 -VerticalFocus 0.52
Save-CroppedBannerJpeg -SourcePath $hero3 -DestPath (Join-Path $destDir 'hero-3-mobile.jpg')  -TargetWidth 2048 -TargetHeight 902 -VerticalFocus 0.50

# 2 Promotional Banners (1 Carousel + 1 Standalone): Desktop (4.5:1 -> 1800x400) & Mobile (2.27:1 -> 2048x902)
Save-CroppedBannerJpeg -SourcePath $promo1 -DestPath (Join-Path $destDir 'promo-1-desktop.jpg') -TargetWidth 1800 -TargetHeight 400 -VerticalFocus 0.56
Save-CroppedBannerJpeg -SourcePath $promo1 -DestPath (Join-Path $destDir 'promo-1-mobile.jpg')  -TargetWidth 2048 -TargetHeight 902 -VerticalFocus 0.55

Save-CroppedBannerJpeg -SourcePath $promo2 -DestPath (Join-Path $destDir 'promo-2-desktop.jpg') -TargetWidth 1800 -TargetHeight 400 -VerticalFocus 0.56
Save-CroppedBannerJpeg -SourcePath $promo2 -DestPath (Join-Path $destDir 'promo-2-mobile.jpg')  -TargetWidth 2048 -TargetHeight 902 -VerticalFocus 0.55

Write-Host "Installed 3 Hero + 2 Promotional banner pairs into $destDir" -ForegroundColor Green
