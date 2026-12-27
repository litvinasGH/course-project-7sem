
pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
        timeout(time: 45, unit: 'MINUTES')
        buildDiscarder(logRotator(
            numToKeepStr: '10',
            artifactNumToKeepStr: '5'
        ))
    }

    parameters {
        booleanParam(
            name: 'DEPLOY_TO_PRODUCTION',
            defaultValue: false,
            description: 'Deploy the tested commit to the Debian production server'
        )
    }

    environment {
        CI = 'true'
        NODE_ENV = 'test'

        // CI-only placeholder values. Never used for production.
        DATABASE_URL = 'postgresql://ci:ci@127.0.0.1:5432/ctrlaltdev_ci?schema=public'
        JWT_SECRET = 'ci-only-not-a-production-secret-change-this-value'
        FRONTEND_URL = 'https://ci.invalid'
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm

                script {
                    env.SOURCE_COMMIT = sh(
                        script: 'git rev-parse HEAD',
                        returnStdout: true
                    ).trim()
                }

                echo "Building commit: ${env.SOURCE_COMMIT}"

                sh 'git log -1 --oneline'
                sh 'git diff --check'
            }
        }

        stage('Environment Check') {
            steps {
                sh '''
                    set -eu

                    echo "Checking Node.js..."

                    node --version
                    npm --version

                    node -e "
                        const major = Number(
                            process.versions.node.split('.')[0]
                        );

                        if (major < 22) {
                            console.error('Node.js 22+ is required');
                            process.exit(1);
                        }
                    "

                    echo "Checking Docker..."

                    docker --version
                    docker compose version

                    echo "Checking required project files..."

                    test -f backend/package.json
                    test -f backend/package-lock.json
                    test -f backend/prisma/schema.prisma

                    test -f frontend/package.json
                    test -f frontend/package-lock.json
                    test -f frontend/Dockerfile

                    test -f backend/Dockerfile
                    test -f docker-compose.yml
                    test -f nginx/nginx.conf

                    echo "Environment check passed."
                '''
            }
        }

        stage('Backend Dependencies') {
            steps {
                dir('backend') {
                    sh 'npm ci --no-audit --no-fund'
                }
            }
        }

        stage('Prisma Validation') {
            steps {
                dir('backend') {
                    sh '''
                        set -eu

                        echo "Generating Prisma Client..."
                        npm run prisma:generate

                        echo "Validating Prisma schema..."
                        npx prisma validate

                        echo "Prisma validation passed."
                    '''
                }
            }
        }

        stage('Backend Tests') {
            steps {
                dir('backend') {
                    sh '''
                        set -eu

                        echo "Running backend tests..."
                        npm test

                        echo "Backend tests passed."
                    '''
                }
            }
        }

        stage('Frontend Dependencies') {
            steps {
                dir('frontend') {
                    sh 'npm ci --no-audit --no-fund'
                }
            }
        }

        stage('Frontend Build') {
            steps {
                dir('frontend') {
                    sh '''
                        set -eu

                        echo "Building production frontend..."

                        npm run build

                        test -s dist/index.html

                        echo "Frontend build passed."
                    '''

                    archiveArtifacts(
                        artifacts: 'dist/**',
                        fingerprint: true
                    )
                }
            }
        }

        stage('Localization Check') {
            steps {
                sh '''
                    set -eu

                    echo "Checking RU/EN localization..."

                    test -f frontend/scripts/check-locale-parity.mjs

                    node frontend/scripts/check-locale-parity.mjs
                '''
            }
        }

        stage('Docker Compose Validation') {
            steps {
                sh '''
                    set -eu

                    created_root_env=0
                    created_backend_env=0

                    cleanup() {
                        if [ "$created_backend_env" = "1" ]; then
                            rm -f backend/.env
                        fi

                        if [ "$created_root_env" = "1" ]; then
                            rm -f .env
                        fi
                    }

                    trap cleanup EXIT

                    umask 077

                    # Supply temporary CI-only values if no local
                    # environment file exists in the Jenkins workspace.

                    if [ ! -f .env ]; then
                        cat > .env <<'EOF'
POSTGRES_USER=ci
POSTGRES_PASSWORD=ci-only-password
POSTGRES_DB=ctrlaltdev_ci
DATABASE_URL=postgresql://ci:ci@db:5432/ctrlaltdev_ci
JWT_SECRET=ci-only-placeholder-secret
UPLOADS_DIR=/tmp/ci-uploads
FRONTEND_URL=https://ci.invalid
GITHUB_CLIENT_ID=ci-placeholder
GITHUB_CLIENT_SECRET=ci-placeholder
GITHUB_CALLBACK_URL=https://ci.invalid/callback
GOOGLE_CLIENT_ID=ci-placeholder
GOOGLE_CLIENT_SECRET=ci-placeholder
GOOGLE_CALLBACK_URL=https://ci.invalid/callback
EOF
                        created_root_env=1
                    fi

                    if grep -q 'backend/.env' docker-compose.yml \
                        && [ ! -f backend/.env ]; then

                        cat > backend/.env <<'EOF'
PORT=3000
DATABASE_URL=postgresql://ci:ci@db:5432/ctrlaltdev_ci
JWT_SECRET=ci-only-placeholder-secret
UPLOADS_DIR=/tmp/ci-uploads
FRONTEND_URL=https://ci.invalid
GITHUB_CLIENT_ID=ci-placeholder
GITHUB_CLIENT_SECRET=ci-placeholder
GITHUB_CALLBACK_URL=https://ci.invalid/callback
GOOGLE_CLIENT_ID=ci-placeholder
GOOGLE_CLIENT_SECRET=ci-placeholder
GOOGLE_CALLBACK_URL=https://ci.invalid/callback
EOF

                        created_backend_env=1
                    fi

                    echo "Validating Docker Compose configuration..."

                    docker compose -f docker-compose.yml config --quiet

                    echo "Docker Compose validation passed."
                '''
            }
        }

        stage('Production Deployment') {
            when {
                expression {
                    return params.DEPLOY_TO_PRODUCTION
                }
            }

            steps {
                script {
                    input(
                        id: 'ProductionApproval',
                        message: "Deploy CtrlAltDev commit ${env.SOURCE_COMMIT} to production?",
                        ok: 'Deploy',
                        submitterParameter: 'DEPLOY_APPROVED_BY'
                    )
                }

                sh '''
                    set -eu

                    echo "Checking deployment helper..."

                    test -x /usr/local/sbin/ctrlaltdev-deploy

                    echo "$SOURCE_COMMIT" |
                        grep -Eq '^[0-9a-f]{40}$'

                    echo "Starting controlled deployment..."

                    sudo -n /usr/local/sbin/ctrlaltdev-deploy "$SOURCE_COMMIT"
                '''

                echo "Deployment command completed."
            }
        }
    }

    post {
        success {
            echo """
                ========================================
                CtrlAltDev CI/CD: SUCCESS
                Commit: ${env.SOURCE_COMMIT}
                ========================================
            """
        }

        failure {
            echo """
                ========================================
                CtrlAltDev CI/CD: FAILED
                Check the stage logs for details.
                ========================================
            """
        }

        aborted {
            echo 'Pipeline was aborted.'
        }

        always {
            echo 'Pipeline execution finished.'
        }
    }
}
