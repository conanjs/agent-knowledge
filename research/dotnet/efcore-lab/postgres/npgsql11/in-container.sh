#!/bin/sh
# Step 2 of npgsql11/run.sh (tracker item T-181), run inside mcr.microsoft.com/dotnet/sdk:11.0 with the lab folder
# mounted at /lab and PGHOST, PGPORT and NUGET_PACKAGES set by run.sh. No step measures time.
set -e
cd /lab
OUT=out/postgres-npgsql11
mkdir -p $OUT work

# a. The container's versions (the image digest comes from run.sh, which knows the image it started).
{ echo "image: $IMAGE"; . /etc/os-release; echo "os: $PRETTY_NAME ($(uname -m))"; echo "sdk: $(dotnet --version)"
  echo "runtimes:"; dotnet --list-runtimes | sed 's/ \[.*//; s/^/  /'; } > $OUT/versions.txt

# b. The concurrency probe: the T-175 program with only its package line changed to 11.0.0. Its first run restores
#    Npgsql.EntityFrameworkCore.PostgreSQL 11.0.0 and its dependencies from nuget.org into NUGET_PACKAGES.
dotnet run src/postgres/npgsql11/pgprobe.cs -- "Host=$PGHOST;Port=$PGPORT;Username=postgres;Database=efprobe" > $OUT/concurrency.txt 2>&1

# c. The migrations app, ../migr-pg's sources built against 11.0.0, into the folder lock-race.sh expects.
dotnet build -c Release src/postgres/npgsql11/migr-pg11 -o work/migr-pg-bin > build-migr-pg11.log 2>&1

# d. Three instances call Migrate() at once on an empty database, three times (the T-175 script, PGHOST added).
for n in 1 2 3; do sh src/postgres/lock-race.sh migr_race$n > $OUT/lock-race-$n.txt 2>&1; done
