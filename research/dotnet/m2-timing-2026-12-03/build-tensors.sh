#!/bin/sh
# Builds simd and count (they need System.Numerics.Tensors 10.0.12) into ../out, packages into ../nuget-packages.
cd "$(dirname "$0")"
export PATH=/opt/homebrew/opt/dotnet@10/bin:$PATH DOTNET_ROOT=/opt/homebrew/opt/dotnet@10/libexec NUGET_PACKAGES="$PWD/../nuget-packages"
for p in simd count; do dotnet build -c Release $p/$p.cs -o ../out/$p -nologo -v q -p:NuGetAudit=false || exit 1; done
ls "$NUGET_PACKAGES"
