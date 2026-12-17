#!/bin/sh
set -eu

if [ "$#" -ne 2 ]; then
    printf 'Usage: %s adjusted.csv output.csv\n' "$0" >&2
    exit 2
fi

runtime="$HOME/.local/opt/geocodile-r"
project_dir=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
export R_HOME="$runtime/usr/lib/R"
export R_LIBS_SITE="$R_HOME/site-library"
export TCL_LIBRARY="$runtime/usr/share/tcltk/tcl8.6"
export TK_LIBRARY="$runtime/usr/share/tcltk/tk8.6"
export LD_LIBRARY_PATH="$R_HOME/lib:$runtime/usr/lib/x86_64-linux-gnu:$runtime/usr/lib/x86_64-linux-gnu/blas:$runtime/usr/lib/x86_64-linux-gnu/lapack${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
exec "$R_HOME/bin/exec/R" --vanilla --slave --file="$project_dir/scripts/gcdkit_major_reference.R" --args "$1" "$2"
