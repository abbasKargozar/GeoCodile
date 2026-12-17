args <- commandArgs(trailingOnly = TRUE)
if (length(args) != 2) stop("Usage: gcdkit_spider_custom.R references.tsv output.tsv")
invisible(capture.output(suppressPackageStartupMessages(library(GCDkit))))
options(gcd.shut.up = TRUE, gcd.menus = "")
input <- read.delim(args[1], check.names = FALSE)
audit_rows <- list()
for (id in unique(input$id)) {
    reference <- input[input$id == id, ]
    samples <- rbind(Sample10 = rep(10, nrow(reference)), Sample20 = rep(20, nrow(reference)))
    colnames(samples) <- reference$element
    normalizer <- matrix(reference$reference, nrow = 1, dimnames = list("Custom reference", reference$element))
    normalized <- spider(samples, normalizer, plot = FALSE)
    for (index in seq_len(nrow(reference))) {
        column <- paste0(reference$element[index], "N")
        audit_rows[[length(audit_rows) + 1]] <- data.frame(id = id, element = reference$element[index],
            sample10 = normalized[1, column], sample20 = normalized[2, column])
    }
}
write.table(do.call(rbind, audit_rows), args[2], sep = "\t", row.names = FALSE, quote = FALSE)
