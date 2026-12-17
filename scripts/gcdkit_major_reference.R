args <- commandArgs(trailingOnly = TRUE)
if (length(args) != 2) stop("Usage: gcdkit_major_reference.R adjusted.csv output.csv")
suppressPackageStartupMessages(library(GCDkit))
options(gcd.shut.up = TRUE, gcd.digits = 14)
data <- read.csv(args[1], check.names = FALSE)
minor <- c("BAO", "CO2", "COO", "CR2O3", "CS2O", "LI2O", "NIO", "RB2O",
           "SO3", "SRO", "V2O3", "ZRO2", "S", "F", "CL")
data <- data[rowSums(data[, paste0(minor, "ADJ"), drop = FALSE]) == 0, , drop = FALSE]
oxides <- c("SiO2", "TiO2", "Al2O3", "Fe2O3", "FeO", "MnO", "MgO", "CaO", "Na2O", "K2O", "P2O5")
samples <- as.matrix(data[, paste0(toupper(oxides), "ADJ"), drop = FALSE])
if (nrow(samples) < 2 || anyNA(samples) || any(rowSums(samples) <= 0)) stop("At least two complete positive-total samples are required")
samples <- samples / rowSums(samples) * 100
colnames(samples) <- oxides
rownames(samples) <- data$CONSECUT
write.csv(CIPW(samples, complete.results = TRUE), args[2])
