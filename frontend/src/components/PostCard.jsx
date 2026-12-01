import styles from "./css/PostCard.module.scss";

// "A" · "A & B" · "A, B & C"
const formatNames = names =>
    names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;

export default function PostCard({ post, index = 0 }) {
    const meta = formatNames(post.models);

    return (
        <a
            className={styles["pc"]}
            href={post.link}
            target="_blank"
            rel="noreferrer"
            style={{ "--i": Math.min(index, 20) }}
            aria-label={`${post.title} — open post on X`}
        >
            <div className={styles["pc__thumb"]}>
                <img src={post.cover} alt={post.title} loading="lazy" />
                <div className={styles["pc__thumb-veil"]} />
                <div className={styles["pc__thumb-cta"]}>
                    <span>
                        View post
                        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M5 11 11 5M6 5h5v5" />
                        </svg>
                    </span>
                </div>
            </div>

            <div className={styles["pc__meta"]}>
                {post.production && <span className={styles["pc__meta-production"]}>{post.production}</span>}
                <h3 className={styles["pc__meta-title"]}>{post.title}</h3>
                <span className={styles["pc__meta-models"]}>{meta}</span>
            </div>
        </a>
    );
}