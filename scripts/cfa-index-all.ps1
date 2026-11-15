# Rebuild every CFA L1 quiz index (pointers + answer letters only, no book text).
# Run from the repo root: .\scripts\cfa-index-all.ps1
$dir = 'D:\Lokesh\CFA\CFA 2025'
$b1 = "$dir\CFA L1 B1 Quantitative Methods, Economics and Corp Issuers.pdf"
$b2 = "$dir\CFA L1 B2 Financial Statement Analysis.pdf"
$b3 = "$dir\CFA LI B3 Fixed Income and Derivatives.pdf"
$b4 = "$dir\CFA L1 B4 Alt Inves., Portfolio Mangament.pdf"
$jobs = @(
  @($b1, 'cfa-2025-b1-quant', 1, 11, 'cfa-quant', 'QM'),
  @($b1, 'cfa-2025-b1-quant', 12, 19, 'cfa-econ', 'ECON'),
  @($b1, 'cfa-2025-b1-quant', 20, 26, 'cfa-corp', 'CORP'),
  @($b2, 'cfa-2025-b2-fsa', 27, 38, 'cfa-fsa', 'FSA'),
  @($b2, 'cfa-2025-b2-fsa', 39, 46, 'cfa-equity', 'EQ'),
  @($b3, 'cfa-2025-b3-fi', 47, 65, 'cfa-fi', 'FI'),
  @($b3, 'cfa-2025-b3-fi', 66, 75, 'cfa-deriv', 'DER'),
  @($b4, 'cfa-2025-b4-alts', 76, 82, 'cfa-alts', 'ALT'),
  @($b4, 'cfa-2025-b4-alts', 83, 88, 'cfa-pm', 'PM'),
  @($b4, 'cfa-2025-b4-alts', 89, 93, 'cfa-ethics', 'ETH')
)
foreach ($j in $jobs) {
  "### $($j[4]) R$($j[2])-R$($j[3])"
  python scripts\cfa-index.py $j[0] $j[1] $j[2] $j[3] "content\tests\$($j[4])" $j[5]
}
